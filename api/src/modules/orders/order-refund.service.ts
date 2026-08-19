import {
  BadGatewayException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthenticatedUser } from 'src/common/roles';
import { AuditService } from '../audit/audit.service';
import { MercadoPagoService } from '../payments/mercadopago.service';
import { PaymentLedgerService } from '../payments/payment-ledger.service';
import { SettingsService } from '../settings/settings.service';
import { OrderDocument } from './schemas/order.schema';
import { OrdersRepository } from './orders.repository';

const REFUND_LEASE_MS = 60_000;
const MAX_REFUND_BACKOFF_MS = 60 * 60_000;

/**
 * Saga de reembolso integral: reserva no Mongo, chama o gateway fora de
 * transação e persiste o resultado. O cancelamento/estoque só ocorre depois.
 */
@Injectable()
export class OrderRefundService {
  constructor(
    private readonly repo: OrdersRepository,
    private readonly mp: MercadoPagoService,
    private readonly settingsService: SettingsService,
    private readonly audit: AuditService,
    private readonly ledger: PaymentLedgerService,
  ) {}

  /** Garante o reembolso integral antes de o cancelamento prosseguir. */
  async ensureFullRefund(
    order: OrderDocument,
    actor?: AuthenticatedUser,
    ip?: string,
  ): Promise<boolean> {
    if (order.refundStatus === 'refunded') return true;

    const unavailableReason = !order.gatewayPaymentId
      ? 'Pagamento aprovado sem identificador do gateway.'
      : null;
    if (unavailableReason) {
      await this.repo.markRefundUnavailable(order.id, unavailableReason);
      await this.recordRefundAudit(
        order,
        'order.refund_failed',
        unavailableReason,
        actor,
        ip,
      );
      throw new ConflictException(
        `${unavailableReason} O pedido não foi cancelado.`,
      );
    }

    const claimed = await this.repo.claimRefund(
      order.id,
      new Date(Date.now() + REFUND_LEASE_MS),
    );
    if (!claimed) {
      const current = await this.repo.findById(order.id);
      if (!current) throw new NotFoundException('Pedido não encontrado.');
      if (current.refundStatus === 'refunded') return true;
      if (current.refundStatus === 'processing') {
        throw new ConflictException(
          'O reembolso deste pedido já está em processamento.',
        );
      }
      throw new ConflictException(
        'Não foi possível reservar o reembolso. Atualize o pedido e tente novamente.',
      );
    }

    // Ledger best-effort: a devolução do dinheiro não pode depender do eixo
    // financeiro novo enquanto `Order` continua sendo a projeção legada.
    const ledgerRefund = await this.ledger.requestRefund({
      orderId: claimed.id as string,
      amount: claimed.total,
      scope: 'full',
      method: 'gateway',
      actor,
      reason: 'Cancelamento do pedido.',
      idempotencyKey: `order-cancel:${claimed.id}:${claimed.refundAttempts}`,
    });

    try {
      const token = await this.settingsService.getMercadoPagoAccessToken();
      if (!token) {
        throw new Error('Token do Mercado Pago não está configurado.');
      }

      const refund = await this.mp.refundPayment(
        token,
        claimed.gatewayPaymentId!,
        `refund-${claimed.id}`,
        claimed.total,
      );
      const completed = await this.repo.completeRefund(
        claimed.id,
        refund.refundId,
      );
      if (!completed) {
        const current = await this.repo.findById(claimed.id);
        if (current?.refundStatus === 'refunded') return true;
        throw new Error(
          'Reembolso confirmado no gateway, mas não persistido localmente.',
        );
      }

      await this.ledger.completeRefund(ledgerRefund, refund.refundId);
      await this.recordRefundAudit(
        completed,
        'order.refund_succeeded',
        `Reembolso integral confirmado no Mercado Pago (${refund.refundId}).`,
        actor,
        ip,
      );
      return true;
    } catch (err) {
      const message = this.safeRefundError(err);
      const delay = Math.min(
        30_000 * 2 ** Math.max(0, claimed.refundAttempts - 1),
        MAX_REFUND_BACKOFF_MS,
      );
      await this.repo.failRefund(
        claimed.id,
        message,
        new Date(Date.now() + delay),
      );
      await this.ledger.failRefund(ledgerRefund, message);
      await this.recordRefundAudit(
        claimed,
        'order.refund_failed',
        message,
        actor,
        ip,
      );
      throw new BadGatewayException(
        `Reembolso não confirmado. O pedido não foi cancelado: ${message}`,
      );
    }
  }

  safeRefundError(err: unknown): string {
    const message =
      err instanceof Error ? err.message : 'Erro desconhecido no reembolso.';
    return message.replace(/Bearer\s+\S+/gi, 'Bearer [redacted]').slice(0, 500);
  }

  private recordRefundAudit(
    order: OrderDocument,
    action: 'order.refund_succeeded' | 'order.refund_failed',
    summary: string,
    actor?: AuthenticatedUser,
    ip?: string,
  ): Promise<void> {
    return this.audit.record({
      action,
      actor,
      ip,
      entity: 'order',
      entityId: order.id as string,
      changedFields: ['refundStatus'],
      summary: `Pedido de ${order.customerName}: ${summary}`,
    });
  }
}
