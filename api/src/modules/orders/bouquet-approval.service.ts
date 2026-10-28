import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import { Types } from 'mongoose';
import type { AuthenticatedUser } from 'src/common/roles';
import {
  currentTenantId,
  runWithTenant,
  tenantStoreOf,
} from 'src/common/tenant-context';
import { AuditService } from '../audit/audit.service';
import { MailService } from '../mail/mail.service';
import { OutboxRepository } from '../outbox/outbox.repository';
import { SettingsService } from '../settings/settings.service';
import { TenantsService } from '../tenants/tenants.service';
import {
  BOUQUET_PREVIEW_ALLOWED_STATUSES,
  type BouquetApprovalPolicy,
  currentBouquetPreview,
  effectiveBouquetState,
} from './bouquet-approval.rules';
import { BouquetPreviewRepository } from './bouquet-preview.repository';
import { OrderQueryService } from './order-query.service';
import type {
  BouquetPreview,
  OrderDocument,
} from './schemas/order.schema';

const EXPIRY_BATCH = 100;

type PreviewWithId = BouquetPreview & { _id: Types.ObjectId };

type BouquetEventType =
  | 'bouquet-preview.sent'
  | 'bouquet-preview.approved'
  | 'bouquet-preview.changes-requested'
  | 'bouquet-preview.expired'
  | 'bouquet-preview.released';

export interface SendBouquetPreviewInput {
  photoUrl: string;
  note?: string;
}

/**
 * Aprovação do buquê pronto.
 *
 * A loja fotografa o arranjo antes de despachar; o comprador vê a foto na
 * página de acompanhamento (o mesmo link com token que já recebeu) e aprova
 * ou pede ajuste. O prazo é curto de propósito — flor não espera —, e o que
 * acontece no silêncio é regra da loja: seguir assim mesmo ou segurar.
 *
 * O despacho é barrado em `OrderStatusService` via `bouquetDispatchBlocker`;
 * aqui moram só as rodadas.
 */
@Injectable()
export class BouquetApprovalService {
  private readonly logger = new Logger(BouquetApprovalService.name);
  private expiring = false;

  constructor(
    private readonly repo: BouquetPreviewRepository,
    private readonly queries: OrderQueryService,
    private readonly settings: SettingsService,
    private readonly outbox: OutboxRepository,
    private readonly audit: AuditService,
    private readonly tenants: TenantsService,
    private readonly mail: MailService,
    private readonly config: ConfigService,
  ) {}

  async policy(): Promise<BouquetApprovalPolicy> {
    const settings = await this.settings.getSettings();
    return {
      enabled: settings.bouquetApprovalEnabled === true,
      windowMinutes: settings.bouquetApprovalWindowMinutes ?? 10,
      onTimeout: settings.bouquetApprovalOnTimeout === 'hold' ? 'hold' : 'ship',
    };
  }

  /** Loja envia a foto do buquê pronto e abre o prazo de resposta. */
  async send(
    orderId: string,
    input: SendBouquetPreviewInput,
    actor: AuthenticatedUser,
    ip?: string,
  ): Promise<OrderDocument> {
    const order = await this.queries.findByIdForAdmin(orderId);
    this.assertCanPreview(order);
    const policy = await this.policy();
    const now = new Date();

    const updated = await this.repo.open(orderId, BOUQUET_PREVIEW_ALLOWED_STATUSES, {
      photoUrl: input.photoUrl.trim(),
      storeNote: (input.note ?? '').trim().slice(0, 500),
      sentAt: now,
      expiresAt: new Date(now.getTime() + policy.windowMinutes * 60_000),
      onTimeout: policy.onTimeout,
      sentBy: actor.email,
    });
    if (!updated) throw this.notPreviewable();

    const preview = currentBouquetPreview(updated.bouquetPreviews) as PreviewWithId;
    await this.publish('bouquet-preview.sent', updated, preview);
    await this.audit.record({
      action: 'order.bouquet_preview',
      actor,
      ip,
      entity: 'order',
      entityId: orderId,
      changedFields: ['bouquetPreviews'],
      summary: `Foto do buquê enviada para ${updated.customerName} (prazo de ${policy.windowMinutes} min).`,
    });
    return updated;
  }

  /**
   * Resposta do comprador, autenticada pelo token da página de
   * acompanhamento. Pedido de ajuste exige dizer o que mudar — "não gostei"
   * sozinho não dá à florista nada com que trabalhar.
   */
  async decideByToken(
    orderId: string,
    token: string,
    approve: boolean,
    comment = '',
  ): Promise<OrderDocument> {
    const order = await this.queries.findPublic(orderId, token);
    const preview = currentBouquetPreview(order.bouquetPreviews) as PreviewWithId | null;
    const now = new Date();
    if (!preview) throw new NotFoundException('Não há foto para aprovar neste pedido.');

    const state = effectiveBouquetState(preview, now);
    if (state === 'expired') {
      await this.expireOne(order, preview, now);
      throw new ConflictException(
        'O prazo para responder terminou. Se quiser mudar algo, fale com a loja.',
      );
    }
    if (state !== 'awaiting') {
      throw new ConflictException('Esta foto já foi respondida.');
    }

    const text = comment.trim().slice(0, 1000);
    if (!approve && text.length < 3) {
      throw new BadRequestException('Conte para a loja o que você gostaria de mudar.');
    }

    const decided = await this.repo.decide(
      orderId,
      preview._id,
      approve ? 'approved' : 'changes_requested',
      text,
      now,
    );
    if (!decided) throw new ConflictException('Esta foto já foi respondida.');

    await this.publish(
      approve ? 'bouquet-preview.approved' : 'bouquet-preview.changes-requested',
      decided,
      currentBouquetPreview(decided.bouquetPreviews) as PreviewWithId,
    );
    return decided;
  }

  /**
   * Loja libera o envio sem esperar: cliente aprovou por telefone, prazo
   * venceu no modo "segurar", ou o ajuste pedido não é possível. Sem nenhuma
   * foto, a liberação vira uma rodada sem imagem — fica registrado que o
   * pedido saiu sem prévia e quem decidiu.
   */
  async release(
    orderId: string,
    actor: AuthenticatedUser,
    ip?: string,
  ): Promise<OrderDocument> {
    const order = await this.queries.findByIdForAdmin(orderId);
    this.assertCanPreview(order);
    const now = new Date();
    const current = currentBouquetPreview(order.bouquetPreviews) as PreviewWithId | null;

    let updated: OrderDocument | null;
    if (!current || current.state === 'replaced') {
      updated = await this.repo.open(orderId, BOUQUET_PREVIEW_ALLOWED_STATUSES, {
        photoUrl: '',
        storeNote: '',
        sentAt: now,
        expiresAt: now,
        onTimeout: 'ship',
        sentBy: actor.email,
        state: 'released',
        decidedAt: now,
        decidedBy: actor.email,
      });
    } else {
      updated = await this.repo.release(orderId, current._id, actor.email, now);
    }
    if (!updated) {
      throw new ConflictException('O envio deste pedido já está liberado.');
    }

    await this.publish(
      'bouquet-preview.released',
      updated,
      currentBouquetPreview(updated.bouquetPreviews) as PreviewWithId,
    );
    await this.audit.record({
      action: 'order.bouquet_preview',
      actor,
      ip,
      entity: 'order',
      entityId: orderId,
      changedFields: ['bouquetPreviews'],
      summary: `Envio liberado sem aprovação do cliente (${updated.customerName}).`,
    });
    return updated;
  }

  /**
   * Grava o vencimento das rodadas sem resposta. A regra já trata o prazo
   * vencido como vencido sem esperar por isto; a varredura existe para o
   * painel e as integrações saberem que o silêncio aconteceu.
   */
  @Cron('*/1 * * * *')
  async expireDue(): Promise<void> {
    if (this.expiring) return;
    this.expiring = true;
    try {
      for (const tenant of await this.tenants.listActive()) {
        try {
          await runWithTenant(tenantStoreOf(tenant), async () => {
            const now = new Date();
            const due = await this.repo.findExpired(now, EXPIRY_BATCH);
            for (const order of due) {
              const preview = currentBouquetPreview(order.bouquetPreviews) as PreviewWithId | null;
              if (preview) await this.expireOne(order, preview, now);
            }
          });
        } catch (err) {
          this.logger.error(
            `Prazo de aprovação do buquê da loja ${tenant.slug}: ${
              err instanceof Error ? err.message : 'erro desconhecido'
            }`,
          );
        }
      }
    } finally {
      this.expiring = false;
    }
  }

  /**
   * E-mail com a foto e o botão para responder. Chamado pela outbox: uma
   * falha aqui volta para a fila com backoff, sem desfazer o envio da foto.
   */
  async notifyCustomer(payload: Record<string, unknown>): Promise<void> {
    const orderId = typeof payload.orderId === 'string' ? payload.orderId : '';
    const order = await this.queries.findByIdForAdmin(orderId);
    const preview = currentBouquetPreview(order.bouquetPreviews) as PreviewWithId | null;
    // Rodada já substituída ou respondida: o e-mail perdeu o sentido.
    if (!preview || String(preview._id) !== payload.previewId) return;
    if (preview.state !== 'awaiting' || !order.customerEmail) return;

    await this.mail.sendBouquetPreview(
      order.customerEmail,
      {
        customerName: order.customerName,
        orderId,
        photoUrl: this.absolute(preview.photoUrl),
        storeNote: preview.storeNote,
        expiresAt: preview.expiresAt,
        onTimeout: preview.onTimeout,
        approvalUrl: await this.trackingUrl(orderId, order.accessToken),
      },
      true,
    );
  }

  /** Endereço público da loja: domínio próprio verificado ou subdomínio. */
  private async storeOrigin(): Promise<string> {
    const tenantId = currentTenantId();
    const tenant = tenantId ? await this.tenants.findById(tenantId) : null;
    if (tenant?.customDomain && tenant.customDomainStatus === 'verified') {
      return `https://${tenant.customDomain}`;
    }
    if (tenant) {
      const domain = this.config.get<string>('platformDomain') ?? 'floruna.com.br';
      return `https://${tenant.slug}.${domain}`;
    }
    return this.config.get<string>('frontendUrl') ?? '';
  }

  private async trackingUrl(orderId: string, token: string): Promise<string> {
    const url = new URL(`/meu-pedido/${encodeURIComponent(orderId)}`, await this.storeOrigin());
    url.searchParams.set('token', token);
    url.hash = 'aprovacao';
    return url.toString();
  }

  /** O upload local devolve caminho; o e-mail precisa de URL absoluta. */
  private absolute(photoUrl: string): string {
    if (/^https?:\/\//.test(photoUrl)) return photoUrl;
    const base = this.config.get<string>('frontendUrl') ?? '';
    return base ? new URL(photoUrl, base).toString() : photoUrl;
  }

  private async expireOne(
    order: OrderDocument,
    preview: PreviewWithId,
    now: Date,
  ): Promise<void> {
    const expired = await this.repo.expire(order.id as string, preview._id, now);
    if (!expired) return;
    await this.publish(
      'bouquet-preview.expired',
      expired,
      currentBouquetPreview(expired.bouquetPreviews) as PreviewWithId,
    );
  }

  private assertCanPreview(order: OrderDocument): void {
    if (order.origin === 'pdv') {
      throw new ConflictException('Venda de balcão não passa por aprovação de foto.');
    }
    if (!BOUQUET_PREVIEW_ALLOWED_STATUSES.includes(order.status)) {
      throw this.notPreviewable();
    }
  }

  private notPreviewable(): ConflictException {
    return new ConflictException(
      'A foto do buquê só pode ser enviada com o pedido confirmado ou em preparo.',
    );
  }

  private async publish(
    type: BouquetEventType,
    order: OrderDocument,
    preview: PreviewWithId,
  ): Promise<void> {
    const previewId = String(preview._id);
    await this.outbox.enqueue({
      type,
      // O pedido é o agregado: é por ele que a página de acompanhamento e o
      // painel recebem o aviso em tempo real.
      aggregateId: order.id as string,
      deduplicationKey: `${type}:${previewId}`,
      payload: {
        orderId: order.id as string,
        previewId,
        round: order.bouquetPreviews.length,
        state: preview.state,
        photoUrl: preview.photoUrl,
        storeNote: preview.storeNote,
        customerComment: preview.customerComment,
        expiresAt: preview.expiresAt.toISOString(),
        onTimeout: preview.onTimeout,
        decidedBy: preview.decidedBy,
      },
    });
  }
}
