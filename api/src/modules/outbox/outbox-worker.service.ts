import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Cron } from '@nestjs/schedule';
import { ClientSession, Model } from 'mongoose';
import {
  currentTenantId,
  runWithTenant,
  tenantStoreOf,
} from 'src/common/tenant-context';
import { TransactionRunner } from 'src/common/transaction.runner';
import { MailService } from '../mail/mail.service';
import { NotificationsService } from '../notifications/notifications.service';
import { OrdersRepository } from '../orders/orders.repository';
import { OrderLoyaltyService } from '../orders/order-loyalty.service';
import {
  ORDER_STATUSES,
  OrderDocument,
  OrderStatus,
} from '../orders/schemas/order.schema';
import { StockService, type SaleEntry } from '../stock/stock.service';
import { TenantsService } from '../tenants/tenants.service';
import { FiscalService } from '../fiscal/fiscal.service';
import { IntegrationsService } from '../integrations/integrations.service';
import { FinanceService } from '../finance/finance.service';
import {
  OutboxEvent,
  OutboxEventDocument,
  OutboxEventType,
} from './schemas/outbox-event.schema';

const LEASE_MS = 5 * 60_000;
const MAX_BACKOFF_MS = 60 * 60_000;
const BATCH_SIZE = 25;
const STATUS_LABELS: Record<OrderStatus, string> = {
  pendente: 'Pendente',
  confirmado: 'Confirmado',
  em_preparo: 'Em preparo',
  em_entrega: 'Em entrega',
  entregue: 'Entregue',
  cancelado: 'Cancelado',
};

@Injectable()
export class OutboxWorkerService {
  private readonly logger = new Logger(OutboxWorkerService.name);
  private readonly runningTenants = new Set<string>();

  constructor(
    @InjectModel(OutboxEvent.name)
    private readonly events: Model<OutboxEventDocument>,
    private readonly orders: OrdersRepository,
    private readonly stock: StockService,
    private readonly notifications: NotificationsService,
    private readonly mail: MailService,
    private readonly tenants: TenantsService,
    private readonly tx: TransactionRunner,
    private readonly config: ConfigService,
    private readonly fiscal: FiscalService,
    private readonly integrations: IntegrationsService,
    private readonly finance: FinanceService,
    private readonly orderLoyalty: OrderLoyaltyService,
  ) {}

  /** Varre todas as lojas; o lease no Mongo coordena múltiplas instâncias. */
  @Cron('*/10 * * * * *')
  async replayPending(): Promise<void> {
    const tenants = await this.tenants.listActive();
    for (const tenant of tenants) {
      try {
        await runWithTenant(tenantStoreOf(tenant), () =>
          this.processCurrentTenantBatch(),
        );
      } catch (err) {
        this.logger.error(
          `Outbox da loja ${tenant.slug}: ${this.safeError(err)}`,
        );
      }
    }
  }

  /** Público para testes operacionais e eventual acionamento administrativo. */
  async processCurrentTenantBatch(limit = BATCH_SIZE): Promise<void> {
    const tenantId = currentTenantId();
    if (!tenantId || this.runningTenants.has(tenantId)) return;
    this.runningTenants.add(tenantId);
    try {
      const now = new Date();
      const due = await this.events
        .find({
          $or: [
            { state: 'pending', nextAttemptAt: { $lte: now } },
            { state: 'failed', nextAttemptAt: { $lte: now } },
            { state: 'processing', leaseUntil: { $lte: now } },
          ],
        })
        .sort({ nextAttemptAt: 1, createdAt: 1 })
        .limit(limit)
        .select('_id')
        .lean()
        .exec();
      for (const event of due) {
        await this.processOne(String(event._id));
      }
    } finally {
      this.runningTenants.delete(tenantId);
    }
  }

  /** Processa um evento específico ainda devido (replay operacional/testes). */
  processEventNow(id: string): Promise<void> {
    return this.processOne(id);
  }

  private async processOne(id: string): Promise<void> {
    const now = new Date();
    const event = await this.events
      .findOneAndUpdate(
        {
          _id: id,
          $or: [
            { state: 'pending', nextAttemptAt: { $lte: now } },
            { state: 'failed', nextAttemptAt: { $lte: now } },
            { state: 'processing', leaseUntil: { $lte: now } },
          ],
        },
        {
          $set: {
            state: 'processing',
            leaseUntil: new Date(now.getTime() + LEASE_MS),
          },
          $inc: { attempts: 1 },
        },
        { new: true },
      )
      .exec();
    if (!event) return;

    try {
      if (this.isNonOrderDomainEvent(event.type)) {
        await this.integrations.deliver(event.type, event.payload);
        await this.markProcessed(event.id);
        return;
      }

      const order = await this.orders.findById(event.aggregateId);
      if (!order) throw new Error('Pedido referenciado pela outbox não existe.');
      const completed = new Set(event.completedSteps ?? []);

      if (event.type === 'fiscal.emit') {
        await this.fiscal.emit(order);
        await this.events.updateOne(
          { _id: event.id, state: 'processing' },
          { $set: { state: 'processed', processedAt: new Date(), leaseUntil: null, lastError: '' } },
        ).exec();
        return;
      }

      if (event.type === 'order.created' && !completed.has('ledger')) {
        const entries = this.saleEntries(event.payload);
        await this.tx.run(async (session) => {
          const pending = await this.events
            .findOne({
              _id: event.id,
              state: 'processing',
              completedSteps: { $ne: 'ledger' },
            })
            .session(session ?? null)
            .exec();
          if (!pending) return;
          await this.stock.recordSales(order.id, entries, session);
          await this.markStep(event.id, 'ledger', session);
        });
        completed.add('ledger');
      }

      if (!completed.has('finance')) {
        await this.finance.ensureOrderReceivable(order);
        await this.markStep(event.id, 'finance');
        completed.add('finance');
      }

      if (!completed.has('notification')) {
        if (event.type === 'order.created') {
          await this.notifications.orderCreated(order);
        } else {
          await this.notifications.orderStatusChanged(
            order,
            this.statusFrom(event.payload),
          );
        }
        await this.markStep(event.id, 'notification');
        completed.add('notification');
      }

      if (!completed.has('email')) {
        await this.sendEmail(event, order);
        await this.markStep(event.id, 'email');
        completed.add('email');
      }

      /*
       * Fidelidade depois da notificação e antes do webhook: o cliente é
       * avisado da entrega mesmo que o crédito falhe, e o passo tem `markStep`
       * próprio, então um retry não credita duas vezes o que já passou.
       */
      if (event.type === 'order.status_changed' && !completed.has('loyalty')) {
        await this.orderLoyalty.applyStatusChange(order);
        await this.markStep(event.id, 'loyalty');
        completed.add('loyalty');
      }

      if (!completed.has('webhook')) {
        await this.integrations.deliver(
          event.type === 'order.created' ? 'order.created' : 'order.status_changed',
          {
            orderId: order.id,
            origin: order.origin,
            status: order.status,
            paymentStatus: order.paymentStatus,
            total: order.total,
          },
        );
        await this.markStep(event.id, 'webhook');
      }

      await this.events
        .updateOne(
          { _id: event.id, state: 'processing' },
          {
            $set: {
              state: 'processed',
              processedAt: new Date(),
              leaseUntil: null,
              lastError: '',
            },
          },
        )
        .exec();
    } catch (err) {
      const message = this.safeError(err);
      const delay = Math.min(
        30_000 * 2 ** Math.max(0, event.attempts - 1),
        MAX_BACKOFF_MS,
      );
      await this.events
        .updateOne(
          { _id: event.id, state: 'processing' },
          {
            $set: {
              state: 'failed',
              leaseUntil: null,
              lastError: message,
              nextAttemptAt: new Date(Date.now() + delay),
            },
          },
        )
        .exec();
      this.logger.error(
        `Outbox ${event.type}/${event.aggregateId}, tentativa ${event.attempts}: ${message}`,
      );
    }
  }

  private markStep(
    eventId: string,
    step: string,
    session?: ClientSession,
  ): Promise<unknown> {
    return this.events
      .updateOne(
        { _id: eventId, state: 'processing' },
        {
          $addToSet: { completedSteps: step },
          $set: { leaseUntil: new Date(Date.now() + LEASE_MS) },
        },
        { session },
      )
      .exec();
  }

  private markProcessed(eventId: string): Promise<unknown> {
    return this.events
      .updateOne(
        { _id: eventId, state: 'processing' },
        {
          $set: {
            state: 'processed',
            processedAt: new Date(),
            leaseUntil: null,
            lastError: '',
          },
        },
      )
      .exec();
  }

  private isNonOrderDomainEvent(
    type: OutboxEventType,
  ): type is Extract<
    OutboxEventType,
      | 'order.placed'
      | 'order.state-transitioned'
      | 'catalog.variant.created'
    | 'catalog.variant.updated'
    | 'catalog.variant.disabled'
    | 'catalog.variant.inventory-linked'
    | 'catalog.category.created'
    | 'catalog.category.updated'
    | 'catalog.category.disabled'
    | 'catalog.category.deleted'
    | 'catalog.collection.created'
    | 'catalog.collection.updated'
    | 'catalog.collection.disabled'
    | 'catalog.collection.deleted'
    | 'catalog.collection.membership-changed'
    | 'inventory.item.created'
    | 'inventory.item.updated'
    | 'inventory.item.disabled'
    | 'composition.created'
    | 'composition.version.published'
    | 'composition.archived'
    | 'payment.intent.created'
    | 'payment.pending'
    | 'payment.paid'
    | 'payment.failed'
    | 'refund.requested'
    | 'refund.completed'
    | 'refund.failed'
    | 'payment.confirmed-manually'
    | 'payment.reconciliation-required'
    | 'inventory.balance.changed'
    | 'inventory.reconciliation.completed'
    | 'inventory.discrepancy.detected'
    | 'inventory.reservation.created'
    | 'inventory.reservation.committed'
    | 'inventory.reservation.released'
    | 'inventory.reservation.expired'
    | 'inventory.lot.consumed'
    | 'inventory.allocation.failed'
    | 'delivery.slot.reserved'
    | 'delivery.slot.released'
    | 'delivery.slot.capacity-changed'
    | 'delivery.blackout.created'
    | 'delivery.promise.quoted'
    | 'delivery.promise.accepted'
    | 'delivery.promise.expired'
    | 'availability.quote.failed'
    | 'checkout.started'
    | 'checkout.completed'
    | 'checkout.failed'
    | 'fulfillment.created'
    | 'fulfillment.scheduled'
    | 'fulfillment.dispatched'
    | 'fulfillment.delivered'
    | 'fulfillment.failed'
    | 'fulfillment.cancelled'
    | 'assembly.planned'
    | 'assembly.allocated'
    | 'assembly.started'
    | 'assembly.ready'
    | 'assembly.blocked'
    | 'assembly.cancelled'
    | 'material.consumed'
    | 'waste.recorded'
    | 'assembly.yield-calculated'
    | 'substitution.proposed'
    | 'substitution.approved'
    | 'substitution.rejected'
    | 'substitution.applied'
    | 'custom-quote.published'
    | 'custom-quote.accepted'
    | 'custom-quote.rejected'
    | 'custom-quote.expired'
    | 'custom-quote.converted'
  > {
    return (
      type === 'order.placed' ||
      type === 'order.state-transitioned' ||
      type.startsWith('catalog.') ||
      type.startsWith('inventory.') ||
      type.startsWith('composition.') ||
      type.startsWith('payment.') ||
      type.startsWith('delivery.') ||
      type.startsWith('availability.') ||
      type.startsWith('checkout.') ||
      type.startsWith('fulfillment.') ||
      type.startsWith('assembly.') ||
      type.startsWith('material.') ||
      type.startsWith('waste.') ||
      type.startsWith('substitution.') ||
      type.startsWith('custom-quote.') ||
      type.startsWith('refund.')
    );
  }

  private async sendEmail(
    event: OutboxEventDocument,
    order: OrderDocument,
  ): Promise<void> {
    if (!order.customerEmail) return;
    const frontendUrl = this.config.get<string>('frontendUrl') ?? '';
    if (event.type === 'order.created') {
      await this.mail.sendOrderConfirmation(
        order.customerEmail,
        {
          customerName: order.customerName,
          orderId: order.id,
          total: order.total,
          items: order.items.map((item) => ({
            name: item.name,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
          })),
          accessToken: order.accessToken,
          frontendUrl,
        },
        true,
      );
      return;
    }

    const status = this.statusFrom(event.payload);
    await this.mail.sendOrderStatusChanged(
      order.customerEmail,
      {
        customerName: order.customerName,
        orderId: order.id,
        status,
        statusLabel: STATUS_LABELS[status],
        accessToken: order.accessToken,
        frontendUrl,
      },
      true,
    );
  }

  private saleEntries(payload: Record<string, unknown>): SaleEntry[] {
    if (!Array.isArray(payload.saleEntries)) {
      throw new Error('Evento order.created sem entradas de estoque.');
    }
    return payload.saleEntries.map((raw) => {
      const entry = raw as Partial<SaleEntry>;
      if (
        typeof entry.productId !== 'string' ||
        typeof entry.productName !== 'string' ||
        typeof entry.quantity !== 'number' ||
        typeof entry.resultingStock !== 'number'
      ) {
        throw new Error('Entrada de estoque inválida na outbox.');
      }
      return entry as SaleEntry;
    });
  }

  private statusFrom(payload: Record<string, unknown>): OrderStatus {
    if (
      typeof payload.status !== 'string' ||
      !ORDER_STATUSES.includes(payload.status as OrderStatus)
    ) {
      throw new Error('Status inválido na outbox.');
    }
    return payload.status as OrderStatus;
  }

  private safeError(err: unknown): string {
    const message = err instanceof Error ? err.message : 'Erro desconhecido.';
    return message.replace(/Bearer\s+\S+/gi, 'Bearer [redacted]').slice(0, 500);
  }
}
