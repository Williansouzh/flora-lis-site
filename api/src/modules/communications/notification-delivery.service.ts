import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import { Types } from 'mongoose';
import {
  currentTenant,
  runWithTenant,
  tenantStoreOf,
} from 'src/common/tenant-context';
import { MailService } from '../mail/mail.service';
import {
  ORDER_STATUS_LABELS,
  OrderStatus,
} from '../orders/schemas/order.schema';
import { OutboxRepository } from '../outbox/outbox.repository';
import { TenantsService } from '../tenants/tenants.service';
import { NotificationsRepository } from './notifications.repository';
import { NotificationTemplatesService } from './notification-templates.service';
import { DeliveryLogRepository } from './delivery-log.repository';
import { NotificationDocument } from './schemas/notification.schema';
import { NotificationTemplateKey } from './schemas/notification-template.schema';

/** Depois disso a mensagem vai para a DLQ e alguém precisa olhar. */
const MAX_ATTEMPTS = 5;
const BASE_BACKOFF_MS = 60_000;
const MAX_BACKOFF_MS = 60 * 60_000;
const DRAIN_BATCH = 50;

const TEMPLATE_BY_EVENT: Record<string, NotificationTemplateKey> = {
  'order.created': 'orderConfirmation',
  'order.status_changed': 'deliveryUpdate',
};

export interface EnqueueOrderEmailInput {
  eventType: 'order.created' | 'order.status_changed';
  orderId: string;
  /** Status que originou o aviso; o texto é renderizado a partir dele. */
  status?: OrderStatus;
  /** Chave do evento de origem — é ela que impede o e-mail duplicado. */
  eventId: string;
}

/**
 * Entrega confiável das mensagens ao cliente (D-022).
 *
 * A mensagem vira um registro com estado, tentativas e prazo próprios: falhar
 * o envio **não** derruba mais o evento de negócio que a originou, e uma
 * mensagem que não entrou em nenhum momento deixa de ser invisível — ela fica
 * como `dead` na fila, com o motivo da última tentativa.
 */
@Injectable()
export class NotificationDeliveryService {
  private readonly logger = new Logger(NotificationDeliveryService.name);
  private draining = false;

  constructor(
    private readonly repo: NotificationsRepository,
    private readonly templates: NotificationTemplatesService,
    private readonly log: DeliveryLogRepository,
    private readonly mail: MailService,
    private readonly outbox: OutboxRepository,
    private readonly tenants: TenantsService,
    private readonly config: ConfigService,
  ) {}

  /**
   * Registra o e-mail devido e tenta entregar na hora. O registro nasce antes
   * do envio: se o processo cair no meio, a varredura retoma.
   */
  async enqueueOrderEmail(
    input: EnqueueOrderEmailInput,
  ): Promise<NotificationDocument | null> {
    const templateKey = TEMPLATE_BY_EVENT[input.eventType];
    if (!templateKey) return null;
    const orderId = new Types.ObjectId(input.orderId);
    const recipient = await this.repo.recipientOf(orderId);
    if (!recipient) return null;

    const template = await this.templates.activeFor(templateKey);
    const status = input.status ?? (recipient.status as OrderStatus);
    const rendered = this.templates.render(template, {
      storeName: this.storeName,
      customerName: recipient.customerName,
      orderId: input.orderId,
      total: formatBRL(recipient.total),
      statusLabel: ORDER_STATUS_LABELS[status] ?? status,
    });

    const { notification } = await this.repo.ensure({
      eventType: input.eventType,
      aggregateId: orderId,
      templateKey,
      templateVersion: template.version,
      subject: rendered.subject,
      recipientMasked: maskEmail(recipient.customerEmail),
      context: { status },
      idempotencyKey: `${input.eventId}:email`,
    });

    await this.attempt(notification.id);
    return notification;
  }

  /** Varre as mensagens devidas de todas as lojas. */
  @Cron('*/30 * * * * *')
  async drainPending(): Promise<void> {
    if (this.draining) return;
    this.draining = true;
    try {
      const tenants = await this.tenants.listActive();
      for (const tenant of tenants) {
        await runWithTenant(tenantStoreOf(tenant), async () => {
          const ids = await this.repo.dueIds(DRAIN_BATCH);
          for (const id of ids) await this.attempt(id);
        }).catch((err: unknown) => {
          this.logger.error(
            `Notificações da loja ${tenant.slug}: ${safeMessage(err)}`,
          );
        });
      }
    } finally {
      this.draining = false;
    }
  }

  /**
   * Uma tentativa de entrega. O lease no documento garante que só uma réplica
   * envia; quem não conseguir o lease simplesmente não faz nada.
   */
  async attempt(id: string): Promise<void> {
    const notification = await this.repo.claim(id);
    if (!notification) return;

    const startedAt = Date.now();
    try {
      await this.send(notification);
      await this.log.record({
        targetType: 'notification',
        targetId: notification.id,
        attempt: notification.attempts,
        outcome: 'delivered',
        durationMs: Date.now() - startedAt,
      });
      await this.repo.markDelivered(notification.id);
      await this.publish('notification.delivered', notification);
    } catch (err) {
      const message = safeMessage(err);
      const dead = notification.attempts >= MAX_ATTEMPTS;
      await this.log.record({
        targetType: 'notification',
        targetId: notification.id,
        attempt: notification.attempts,
        outcome: 'failed',
        detail: message,
        durationMs: Date.now() - startedAt,
      });
      await this.repo.markFailed(
        notification.id,
        dead ? 'dead' : 'failed',
        message,
        new Date(Date.now() + backoffOf(notification.attempts)),
      );
      if (dead) {
        await this.publish('notification.failed', notification, message);
        this.logger.error(
          `Notificação ${notification.eventType}/${String(notification.aggregateId)} desistiu após ${notification.attempts} tentativas: ${message}`,
        );
      }
    }
  }

  private async send(notification: NotificationDocument): Promise<void> {
    const recipient = await this.repo.recipientOf(notification.aggregateId);
    if (!recipient) throw new Error('Destinatário não está mais disponível.');
    const template = await this.templates.version(
      notification.templateKey,
      notification.templateVersion,
    );
    if (!template) throw new Error('Versão do texto não encontrada.');

    const status = (notification.context?.status as OrderStatus) ?? 'pendente';
    const rendered = this.templates.render(template, {
      storeName: this.storeName,
      customerName: recipient.customerName,
      orderId: String(notification.aggregateId),
      total: formatBRL(recipient.total),
      statusLabel: ORDER_STATUS_LABELS[status] ?? status,
    });
    const frontendUrl = this.config.get<string>('frontendUrl') ?? '';

    if (notification.eventType === 'order.created') {
      await this.mail.sendOrderConfirmation(
        recipient.customerEmail,
        {
          customerName: recipient.customerName,
          orderId: String(notification.aggregateId),
          total: recipient.total,
          items: recipient.items,
          accessToken: recipient.accessToken,
          frontendUrl,
          subject: rendered.subject,
          intro: rendered.body,
        },
        true,
      );
      return;
    }

    await this.mail.sendOrderStatusChanged(
      recipient.customerEmail,
      {
        customerName: recipient.customerName,
        orderId: String(notification.aggregateId),
        status,
        statusLabel: ORDER_STATUS_LABELS[status] ?? status,
        accessToken: recipient.accessToken,
        frontendUrl,
        subject: rendered.subject,
        intro: rendered.body,
      },
      true,
    );
  }

  private async publish(
    type: 'notification.delivered' | 'notification.failed',
    notification: NotificationDocument,
    error?: string,
  ): Promise<void> {
    try {
      await this.outbox.enqueue({
        type,
        aggregateId: notification.id,
        deduplicationKey: `${type}:${notification.id}`,
        payload: {
          notificationId: notification.id,
          eventType: notification.eventType,
          orderId: String(notification.aggregateId),
          channel: notification.channel,
          templateKey: notification.templateKey,
          templateVersion: notification.templateVersion,
          attempts: notification.attempts,
          ...(error ? { error } : {}),
        },
      });
    } catch (err) {
      // Publicar o resultado é observabilidade: nunca desfaz a entrega.
      this.logger.warn(`Evento ${type} não publicado: ${safeMessage(err)}`);
    }
  }

  private get storeName(): string {
    return currentTenant()?.name ?? 'Sua floricultura';
  }
}

function backoffOf(attempts: number): number {
  return Math.min(BASE_BACKOFF_MS * 2 ** Math.max(0, attempts - 1), MAX_BACKOFF_MS);
}

function formatBRL(cents: number): string {
  return (cents / 100).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
}

/** `ana@gmail.com` → `an***@gmail.com`. Identifica sem repetir o endereço. */
function maskEmail(value: string): string {
  const [user, domain] = value.split('@');
  if (!domain) return '***';
  return `${user.slice(0, 2)}***@${domain}`.slice(0, 120);
}

function safeMessage(err: unknown): string {
  const message = err instanceof Error ? err.message : 'Erro desconhecido.';
  return message
    .replace(/Bearer\s+\S+/gi, 'Bearer [redacted]')
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[email]')
    .slice(0, 300);
}
