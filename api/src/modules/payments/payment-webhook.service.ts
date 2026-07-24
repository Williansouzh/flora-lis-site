import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Cron } from '@nestjs/schedule';
import { Model } from 'mongoose';
import { runWithTenant, tenantStoreOf } from 'src/common/tenant-context';
import { OrdersRepository } from '../orders/orders.repository';
import { OrderStatusService } from '../orders/order-status.service';
import { PaymentInitializationService } from '../orders/payment-initialization.service';
import { SettingsService } from '../settings/settings.service';
import { TenantsService } from '../tenants/tenants.service';
import { MercadoPagoService } from './mercadopago.service';
import {
  PaymentWebhookEvent,
  PaymentWebhookEventDocument,
} from './schemas/payment-webhook-event.schema';

const LEASE_MS = 60_000;
const MAX_BACKOFF_MS = 60 * 60_000;
const RETRY_BATCH = 25;
const RECONCILIATION_BATCH = 50;

@Injectable()
export class PaymentWebhookService {
  private readonly logger = new Logger(PaymentWebhookService.name);
  private replayRunning = false;
  private reconciliationRunning = false;
  private refundRecoveryRunning = false;
  private initializationRecoveryRunning = false;

  constructor(
    @InjectModel(PaymentWebhookEvent.name)
    private readonly events: Model<PaymentWebhookEventDocument>,
    private readonly settings: SettingsService,
    private readonly orderStatus: OrderStatusService,
    private readonly paymentInitialization: PaymentInitializationService,
    private readonly orderRepo: OrdersRepository,
    private readonly tenants: TenantsService,
    private readonly mercadoPago: MercadoPagoService,
  ) {}

  /**
   * Persiste antes de processar. Se o processamento falhar, a resposta ao
   * gateway ainda pode ser 200 porque o replay ficou durável no Mongo.
   */
  async receive(paymentId: string): Promise<void> {
    const now = new Date();
    try {
      await this.events
        .findOneAndUpdate(
          { providerPaymentId: paymentId },
          {
            $setOnInsert: {
              providerPaymentId: paymentId,
              state: 'pending',
              attempts: 0,
              nextAttemptAt: now,
            },
            $set: { lastReceivedAt: now },
          },
          { upsert: true, new: true, runValidators: true },
        )
        .exec();
    } catch (err) {
      // Corrida entre duas entregas: o índice único escolhe a vencedora.
      if ((err as { code?: number }).code !== 11000) throw err;
      await this.events
        .updateOne(
          { providerPaymentId: paymentId },
          { $set: { lastReceivedAt: now } },
        )
        .exec();
    }

    // Uma nova notificação reabre eventos já concluídos/falhos. Não toma um
    // evento que outra instância está processando sob lease.
    await this.events
      .updateOne(
        { providerPaymentId: paymentId, state: { $ne: 'processing' } },
        { $set: { state: 'pending', nextAttemptAt: now } },
      )
      .exec();

    await this.processOne(paymentId);
  }

  /** Replay de falhas e leases abandonados, tenant por tenant. */
  @Cron('* * * * *')
  async replayPending(): Promise<void> {
    if (this.replayRunning) return;
    this.replayRunning = true;
    try {
      const tenants = await this.tenants.listActive();
      for (const tenant of tenants) {
        try {
          await runWithTenant(tenantStoreOf(tenant), async () => {
            const now = new Date();
            const due = await this.events
              .find({
                $or: [
                  { state: 'pending', nextAttemptAt: { $lte: now } },
                  { state: 'failed', nextAttemptAt: { $lte: now } },
                  { state: 'processing', leaseUntil: { $lte: now } },
                ],
              })
              .sort({ nextAttemptAt: 1 })
              .limit(RETRY_BATCH)
              .select('providerPaymentId')
              .lean()
              .exec();
            for (const event of due) {
              try {
                await this.processOne(event.providerPaymentId);
              } catch (err) {
                this.logger.error(
                  `Replay ${event.providerPaymentId}: ${this.safeError(err)}`,
                );
              }
            }
          });
        } catch (err) {
          this.logger.error(
            `Replay da loja ${tenant.slug}: ${this.safeError(err)}`,
          );
        }
      }
    } finally {
      this.replayRunning = false;
    }
  }

  /**
   * Rede de segurança quando o provedor não entregar webhook: relê pagamentos
   * pendentes a cada dez minutos. A inbox continua fornecendo lock/retry.
   */
  @Cron('*/10 * * * *')
  async reconcilePendingPayments(): Promise<void> {
    if (this.reconciliationRunning) return;
    this.reconciliationRunning = true;
    try {
      const tenants = await this.tenants.listActive();
      for (const tenant of tenants) {
        try {
          await runWithTenant(tenantStoreOf(tenant), async () => {
            const due = await this.orderRepo.findPaymentsDueForReconciliation(
              RECONCILIATION_BATCH,
            );
            for (const order of due) {
              if (!order.gatewayPaymentId) continue;
              try {
                await this.receive(order.gatewayPaymentId);
                await this.orderRepo.markPaymentChecked(order.id, new Date());
              } catch (err) {
                this.logger.error(
                  `Reconciliação ${order.gatewayPaymentId}: ${this.safeError(err)}`,
                );
              }
            }
          });
        } catch (err) {
          this.logger.error(
            `Reconciliação da loja ${tenant.slug}: ${this.safeError(err)}`,
          );
        }
      }
    } finally {
      this.reconciliationRunning = false;
    }
  }

  /** Recupera sagas de reembolso interrompidas, com lock no próprio pedido. */
  @Cron('* * * * *')
  async recoverRefunds(): Promise<void> {
    if (this.refundRecoveryRunning) return;
    this.refundRecoveryRunning = true;
    try {
      const tenants = await this.tenants.listActive();
      for (const tenant of tenants) {
        try {
          await runWithTenant(tenantStoreOf(tenant), () =>
            this.orderStatus.recoverRefundCancellations(),
          );
        } catch (err) {
          this.logger.error(
            `Recuperação de reembolsos da loja ${tenant.slug}: ${this.safeError(err)}`,
          );
        }
      }
    } finally {
      this.refundRecoveryRunning = false;
    }
  }

  /** Retoma criação de cobrança interrompida ou falha, tenant por tenant. */
  @Cron('* * * * *')
  async recoverPaymentInitializations(): Promise<void> {
    if (this.initializationRecoveryRunning) return;
    this.initializationRecoveryRunning = true;
    try {
      const tenants = await this.tenants.listActive();
      for (const tenant of tenants) {
        try {
          await runWithTenant(tenantStoreOf(tenant), () =>
            this.paymentInitialization.recoverDue(),
          );
        } catch (err) {
          this.logger.error(
            `Recuperação de cobranças da loja ${tenant.slug}: ${this.safeError(err)}`,
          );
        }
      }
    } finally {
      this.initializationRecoveryRunning = false;
    }
  }

  private async processOne(paymentId: string): Promise<boolean> {
    const now = new Date();
    const event = await this.events
      .findOneAndUpdate(
        {
          providerPaymentId: paymentId,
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
    if (!event) return false;

    try {
      const token = await this.settings.getMercadoPagoAccessToken();
      if (!token) throw new Error('Mercado Pago não configurado para a loja.');

      const info = await this.mercadoPago.getPaymentInfo(token, paymentId);
      if (!info.orderId) {
        throw new Error('Pagamento sem referência de pedido.');
      }

      if (
        info.status === 'approved' ||
        info.status === 'rejected' ||
        info.status === 'cancelled'
      ) {
        await this.orderStatus.updateStatusByGatewayReference(
          info.orderId,
          info.status,
          paymentId,
          info.transactionAmount,
        );
      }

      await this.events
        .updateOne(
          { _id: event._id, state: 'processing' },
          {
            $set: {
              state: 'processed',
              processedAt: new Date(),
              observedStatus: info.status,
              lastError: '',
              leaseUntil: null,
            },
          },
        )
        .exec();
      return true;
    } catch (err) {
      const message = this.safeError(err);
      const delay = Math.min(
        30_000 * 2 ** Math.max(0, event.attempts - 1),
        MAX_BACKOFF_MS,
      );
      await this.events
        .updateOne(
          { _id: event._id, state: 'processing' },
          {
            $set: {
              state: 'failed',
              lastError: message,
              leaseUntil: null,
              nextAttemptAt: new Date(Date.now() + delay),
            },
          },
        )
        .exec();
      this.logger.error(
        `Payment ${paymentId}: tentativa ${event.attempts} falhou: ${message}`,
      );
      return false;
    }
  }

  private safeError(err: unknown): string {
    const message = err instanceof Error ? err.message : 'Erro desconhecido.';
    return message.replace(/Bearer\s+\S+/gi, 'Bearer [redacted]').slice(0, 500);
  }
}
