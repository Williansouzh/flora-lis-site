import { createHmac } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { SecretEncryptionService } from 'src/common/security/secret-encryption.service';
import {
  currentTenantId,
  runWithTenant,
  tenantStoreOf,
} from 'src/common/tenant-context';
import { OutboxRepository } from '../outbox/outbox.repository';
import { TenantsService } from '../tenants/tenants.service';
import { DeliveryLogRepository } from './delivery-log.repository';
import { WebhooksRepository } from './webhooks.repository';
import { WebhookDeliveryDocument } from './schemas/webhook-delivery.schema';
import { WebhookSubscriptionDocument } from './schemas/webhook-subscription.schema';
import { assertPublicHttpsUrl } from './webhook-url';

const MAX_ATTEMPTS = 6;
const BASE_BACKOFF_MS = 30_000;
const MAX_BACKOFF_MS = 60 * 60_000;
const REQUEST_TIMEOUT_MS = 10_000;
const FAILING_AFTER = 3;
const DRAIN_BATCH = 50;
const RESPONSE_SNIPPET = 200;

/**
 * Entrega de webhooks com tentativa persistida e DLQ (D-022).
 *
 * A entrega é **por assinatura**: parceiro fora do ar não segura o outro, e o
 * evento de negócio que originou o aviso não fica preso ao servidor do
 * parceiro. Antes, uma URL morta reprocessava o pedido inteiro na outbox.
 */
@Injectable()
export class WebhookDispatcherService {
  private readonly logger = new Logger(WebhookDispatcherService.name);
  private draining = false;

  constructor(
    private readonly repo: WebhooksRepository,
    private readonly log: DeliveryLogRepository,
    private readonly encryption: SecretEncryptionService,
    private readonly outbox: OutboxRepository,
    private readonly tenants: TenantsService,
  ) {}

  /**
   * Registra a entrega devida a cada assinatura interessada e tenta na hora.
   *
   * Eventos `webhook.*` **não** são propagados: entregar o resultado de uma
   * entrega geraria outra entrega, sem fim.
   */
  async enqueue(
    eventType: string,
    payload: Record<string, unknown>,
    eventId: string,
  ): Promise<void> {
    if (eventType.startsWith('webhook.')) return;
    const subscriptions = await this.repo.activeFor(eventType);
    for (const subscription of subscriptions) {
      const { delivery } = await this.repo.ensureDelivery({
        subscriptionId: subscription.id,
        eventType,
        eventId,
        payload,
      });
      await this.attempt(delivery.id);
    }
  }

  /** Espelha a configuração de integração da loja como assinatura. */
  syncSubscription(input: {
    url: string;
    events: string[];
    active: boolean;
    secretEncrypted?: string;
  }): Promise<WebhookSubscriptionDocument | null> {
    return this.repo.upsertSubscription(input);
  }

  /** Saúde do endpoint, para a tela de integrações. */
  async healthOf(url: string) {
    if (!url) return null;
    const subscriptions = await this.repo.listSubscriptions();
    return subscriptions.find((item) => item.url === url) ?? null;
  }

  @Cron('*/30 * * * * *')
  async drainPending(): Promise<void> {
    if (this.draining) return;
    this.draining = true;
    try {
      const tenants = await this.tenants.listActive();
      for (const tenant of tenants) {
        await runWithTenant(tenantStoreOf(tenant), async () => {
          const ids = await this.repo.dueDeliveryIds(DRAIN_BATCH);
          for (const id of ids) await this.attempt(id);
        }).catch((err: unknown) => {
          this.logger.error(
            `Webhooks da loja ${tenant.slug}: ${safeMessage(err)}`,
          );
        });
      }
    } finally {
      this.draining = false;
    }
  }

  /** Uma tentativa. Falhar aqui nunca propaga para quem gerou o evento. */
  async attempt(id: string): Promise<void> {
    const delivery = await this.repo.claimDelivery(id);
    if (!delivery) return;
    const subscription = await this.repo.findSubscription(
      delivery.subscriptionId,
    );
    if (!subscription || !subscription.active) {
      await this.repo.markDeliveryFailed(
        delivery.id,
        'dead',
        'Assinatura removida ou desativada.',
        new Date(),
        null,
      );
      return;
    }

    const startedAt = Date.now();
    try {
      const status = await this.send(subscription, delivery);
      await this.log.record({
        targetType: 'webhook',
        targetId: delivery.id,
        attempt: delivery.attempts,
        outcome: 'delivered',
        statusCode: status.code,
        detail: status.snippet,
        durationMs: Date.now() - startedAt,
      });
      await this.repo.markDeliveryDelivered(delivery.id, status.code);
      await this.repo.subscriptionOutcome(subscription.id, { ok: true });
    } catch (err) {
      const message = safeMessage(err);
      const statusCode = err instanceof HttpStatusError ? err.statusCode : null;
      const dead = delivery.attempts >= MAX_ATTEMPTS;
      await this.log.record({
        targetType: 'webhook',
        targetId: delivery.id,
        attempt: delivery.attempts,
        outcome: 'failed',
        statusCode,
        detail: message,
        durationMs: Date.now() - startedAt,
      });
      await this.repo.markDeliveryFailed(
        delivery.id,
        dead ? 'dead' : 'failed',
        message,
        new Date(Date.now() + backoffOf(delivery.attempts)),
        statusCode,
      );
      await this.repo.subscriptionOutcome(subscription.id, {
        ok: false,
        error: message,
      });
      if (subscription.consecutiveFailures + 1 >= FAILING_AFTER) {
        await this.repo.markFailing(subscription.id);
      }
      if (dead) {
        await this.deadLetter(delivery, message);
        this.logger.error(
          `Webhook ${delivery.eventType} para ${subscription.url} desistiu após ${delivery.attempts} tentativas: ${message}`,
        );
      }
    }
  }

  private async send(
    subscription: WebhookSubscriptionDocument,
    delivery: WebhookDeliveryDocument,
  ): Promise<{ code: number; snippet: string }> {
    const url = assertPublicHttpsUrl(subscription.url);
    if (!subscription.secretEncrypted) {
      throw new Error('Assinatura sem segredo configurado.');
    }
    const body = JSON.stringify({
      id: delivery.id,
      event: delivery.eventType,
      occurredAt: new Date().toISOString(),
      data: delivery.payload,
    });
    const secret = this.encryption.decrypt(
      subscription.secretEncrypted,
      this.encryptionContext(),
    ).plaintext;
    const signature = createHmac('sha256', secret).update(body).digest('hex');

    const response = await fetch(url.toString(), {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'user-agent': 'FloraLis-Webhooks/1.0',
        'x-flora-signature': `sha256=${signature}`,
        'x-flora-delivery': delivery.id,
        'x-flora-event': delivery.eventType,
        'x-flora-attempt': String(delivery.attempts),
      },
      body,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    const snippet = await readSnippet(response);
    if (!response.ok) {
      throw new HttpStatusError(response.status, snippet);
    }
    return { code: response.status, snippet };
  }

  private async deadLetter(
    delivery: WebhookDeliveryDocument,
    error: string,
  ): Promise<void> {
    try {
      await this.outbox.enqueue({
        type: 'webhook.dead-lettered',
        aggregateId: delivery.id,
        deduplicationKey: `webhook.dead-lettered:${delivery.id}`,
        payload: {
          deliveryId: delivery.id,
          subscriptionId: String(delivery.subscriptionId),
          eventType: delivery.eventType,
          eventId: delivery.eventId,
          attempts: delivery.attempts,
          error,
        },
      });
    } catch (err) {
      this.logger.warn(`DLQ não publicada: ${safeMessage(err)}`);
    }
  }

  /**
   * Mesmo contexto usado pela tela de integrações — é o segredo dela que a
   * assinatura herdou, e trocar o contexto tornaria o cofre ilegível.
   */
  private encryptionContext(): string {
    return `${currentTenantId()}:integration:webhook`;
  }
}

/** Erro com o status HTTP do parceiro, para o log guardar o código. */
class HttpStatusError extends Error {
  constructor(readonly statusCode: number, detail: string) {
    super(`HTTP ${statusCode}${detail ? `: ${detail}` : ''}`);
  }
}

async function readSnippet(response: Response): Promise<string> {
  try {
    const text = await response.text();
    return text.replace(/\s+/g, ' ').trim().slice(0, RESPONSE_SNIPPET);
  } catch {
    return '';
  }
}

function backoffOf(attempts: number): number {
  return Math.min(
    BASE_BACKOFF_MS * 2 ** Math.max(0, attempts - 1),
    MAX_BACKOFF_MS,
  );
}

function safeMessage(err: unknown): string {
  const message = err instanceof Error ? err.message : 'Falha de entrega.';
  return message
    .replace(/Bearer\s+\S+/gi, 'Bearer [redacted]')
    .replace(/whsec_[A-Za-z0-9_-]+/g, '[secret]')
    .slice(0, 300);
}
