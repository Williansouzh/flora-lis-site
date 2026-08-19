import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { runWithTenant, tenantStoreOf } from 'src/common/tenant-context';
import { OrdersRepository } from '../orders/orders.repository';
import { TenantsService } from '../tenants/tenants.service';
import { PaymentLedgerService } from './payment-ledger.service';

/** Tempo normal entre criar o pedido e ter a instrução de cobrança pronta. */
const SETTLE_GRACE_MS = 5 * 60_000;
/** Fora desta janela a divergência é histórica e sai do lote recorrente. */
const RECONCILIATION_WINDOW_MS = 7 * 24 * 60 * 60_000;
/**
 * Tempo após o qual um Pix da própria loja sem confirmação vira pendência
 * humana: o dinheiro pode ter caído na conta e ninguém ter registrado.
 */
const MANUAL_CONFIRMATION_GRACE_MS = 48 * 60 * 60_000;
const BATCH = 50;

/**
 * Reconciliação entre o ledger e a projeção legada de `Order`.
 *
 * Cura apenas o que é comprovável a partir da própria projeção (o trilho de
 * cobrança). Não fabrica transaction nem refund: um pagamento sem fato no
 * ledger vira divergência contada e registrada, não um fato inventado.
 */
@Injectable()
export class PaymentLedgerReconciliationService {
  private readonly logger = new Logger(PaymentLedgerReconciliationService.name);
  private running = false;

  constructor(
    private readonly ledger: PaymentLedgerService,
    private readonly orders: OrdersRepository,
    private readonly tenants: TenantsService,
  ) {}

  @Cron('*/15 * * * *')
  async reconcileAllTenants(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      const tenants = await this.tenants.listActive();
      for (const tenant of tenants) {
        try {
          await runWithTenant(tenantStoreOf(tenant), () =>
            this.reconcileCurrentTenant(),
          );
        } catch (err) {
          this.logger.error(
            `Reconciliação do ledger da loja ${tenant.slug}: ${
              (err as Error).message
            }`,
          );
        }
      }
    } finally {
      this.running = false;
    }
  }

  /** Público para acionamento operacional e testes. */
  async reconcileCurrentTenant(limit = BATCH): Promise<void> {
    const now = Date.now();
    const pending = await this.ledger.findUnsettledIntents(
      new Date(now - RECONCILIATION_WINDOW_MS),
      new Date(now - SETTLE_GRACE_MS),
      limit,
    );

    for (const intent of pending) {
      const order = await this.orders.findById(intent.orderId);
      if (!order) {
        this.ledger.divergence(
          `intenção ${String(intent._id)} sem pedido correspondente.`,
        );
        continue;
      }

      if (order.paymentRail && intent.status === 'requires_action') {
        await this.ledger.markInitialized(
          intent.orderId,
          order.paymentRail,
          order.gatewayPaymentId,
        );
      }

      if ((order.paymentStatus ?? 'pending') !== 'pending') {
        this.ledger.divergence(
          `pedido ${intent.orderId} está ${order.paymentStatus} na projeção e ` +
            `sem fato de cobrança no ledger.`,
        );
      }
    }

    await this.alertManualConfirmations(now, limit);
  }

  /**
   * Pix da loja parado tempo demais: ninguém confirma sozinho, então o alerta
   * é a única forma de o dinheiro recebido não ficar invisível. O evento sai
   * uma vez por intenção — a chave de deduplicação da outbox garante isso.
   */
  private async alertManualConfirmations(
    now: number,
    limit: number,
  ): Promise<void> {
    const pending = await this.ledger.findAwaitingManualConfirmation(
      new Date(now - RECONCILIATION_WINDOW_MS),
      new Date(now - MANUAL_CONFIRMATION_GRACE_MS),
      limit,
    );
    for (const intent of pending) {
      await this.ledger.flagReconciliationRequired(
        intent,
        'pix_offline_awaiting_manual_confirmation',
      );
    }
  }
}
