import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Types } from 'mongoose';
import { TransactionRunner } from 'src/common/transaction.runner';
import type { AuthenticatedUser } from 'src/common/roles';
import { AuditService } from '../audit/audit.service';
import { StockService } from '../stock/stock.service';
import { OutboxRepository } from '../outbox/outbox.repository';
import { FiscalService } from '../fiscal/fiscal.service';
import {
  OrderDocument,
  OrderStatus,
  PaymentStatus,
} from './schemas/order.schema';
import { OrdersRepository } from './orders.repository';
import {
  allowedSourcesFor,
  ORDER_STATUS_LABELS,
} from './order-status.constants';
import { OrderRefundService } from './order-refund.service';

/**
 * Máquina de estados do pedido: transições compare-and-swap, estorno de
 * estoque na mesma transação e a ponte webhook → estado financeiro.
 */
@Injectable()
export class OrderStatusService {
  private readonly logger = new Logger(OrderStatusService.name);

  constructor(
    private readonly repo: OrdersRepository,
    private readonly stock: StockService,
    private readonly tx: TransactionRunner,
    private readonly audit: AuditService,
    private readonly outbox: OutboxRepository,
    private readonly fiscal: FiscalService,
    private readonly refunds: OrderRefundService,
  ) {}

  async updateStatus(
    id: string,
    status: OrderStatus,
    actor?: AuthenticatedUser,
    ip?: string,
  ): Promise<OrderDocument> {
    let hasConfirmedRefund = false;
    if (status === 'cancelado') {
      const current = await this.safeFindById(id);
      if (!current) throw new NotFoundException('Pedido não encontrado.');
      if (current.status === 'entregue') {
        throw new ConflictException(
          'Pedido entregue não pode ser cancelado automaticamente.',
        );
      }
      if ((current.paymentStatus ?? 'pending') === 'approved') {
        hasConfirmedRefund = await this.refunds.ensureFullRefund(
          current,
          actor,
          ip,
        );
      }
    }

    let transition;
    try {
      transition = await this.transitionOrderStatus(id, status);
    } catch (err) {
      if (status === 'cancelado' && hasConfirmedRefund) {
        await this.repo.markPaymentReconciliationIssue(
          id,
          'refund_completed_order_not_cancelled',
        );
        this.logger.error(
          `Pedido ${id}: reembolso concluído, mas o cancelamento local falhou.`,
        );
      }
      throw err;
    }
    if (!transition.changed) return transition.order;

    await this.audit.record({
      action: 'order.status_changed',
      actor,
      ip,
      entity: 'order',
      entityId: transition.order.id as string,
      changedFields: ['status'],
      summary: `Pedido de ${transition.order.customerName}: ${
        ORDER_STATUS_LABELS[transition.beforeStatus] ?? transition.beforeStatus
      } → ${ORDER_STATUS_LABELS[status] ?? status}`,
    });

    return transition.order;
  }

  /**
   * Retoma timeouts, leases abandonados e o raro caso em que o gateway
   * confirmou antes de o cancelamento local ser concluído.
   */
  async recoverRefundCancellations(limit = 25): Promise<void> {
    const due = await this.repo.findRefundsDueForRecovery(limit);
    for (const order of due) {
      try {
        await this.updateStatus(order.id, 'cancelado');
      } catch (err) {
        this.logger.warn(
          `Recuperação do reembolso do pedido ${order.id}: ${this.refunds.safeRefundError(err)}`,
        );
      }
    }
  }

  /**
   * Atualiza o status a partir do webhook do gateway. O `external_reference`
   * enviado ao MP é o `accessToken` do pedido (o pedido ainda não tem id no
   * momento da criação do pagamento) — a busca é por ele.
   */
  async updateStatusByGatewayReference(
    externalReference: string,
    paymentStatus: Exclude<PaymentStatus, 'pending'>,
    gatewayPaymentId: string,
    transactionAmount: number,
  ): Promise<void> {
    let changedOrder: OrderDocument | null = null;

    await this.tx.run(async (session) => {
      const order = await this.repo.findByAccessToken(externalReference, session);
      if (!order) return;

      if (Math.round(transactionAmount) !== order.total) {
        throw new ConflictException(
          `Pagamento ${gatewayPaymentId} tem valor divergente do pedido.`,
        );
      }

      const currentPaymentStatus = order.paymentStatus ?? 'pending';
      if (currentPaymentStatus === paymentStatus) return;
      if (currentPaymentStatus !== 'pending') {
        throw new ConflictException(
          `Pagamento já está em estado terminal: ${currentPaymentStatus}.`,
        );
      }

      const paymentChanged = await this.repo.transitionPaymentStatus(
        order.id,
        ['pending'],
        paymentStatus,
        gatewayPaymentId,
        session,
      );
      if (!paymentChanged) return;

      const targetStatus: OrderStatus =
        paymentStatus === 'approved' ? 'confirmado' : 'cancelado';
      const before = await this.repo.transitionStatus(
        order.id,
        ['pendente'],
        targetStatus,
        session,
      );

      // O pagamento pode chegar quando um operador já avançou/cancelou o
      // pedido. O estado financeiro é preservado para reconciliação, mas o
      // webhook não sobrescreve a operação humana.
      if (!before) {
        const current = await this.repo.findById(order.id, session);
        if (
          current?.status === 'cancelado' &&
          paymentStatus === 'approved'
        ) {
          await this.repo.markPaymentReconciliationIssue(
            order.id,
            'approved_after_order_cancelled',
            session,
          );
          this.logger.error(
            `Pedido ${order.id}: pagamento aprovado depois do cancelamento; reembolso/reconciliação obrigatória.`,
          );
        } else if (
          current &&
          current.status !== 'cancelado' &&
          paymentStatus !== 'approved'
        ) {
          await this.repo.markPaymentReconciliationIssue(
            order.id,
            'payment_failed_after_fulfillment_started',
            session,
          );
          this.logger.error(
            `Pedido ${order.id}: pagamento falhou após o fulfillment avançar; reconciliação obrigatória.`,
          );
        }
        return;
      }

      if (targetStatus === 'cancelado') {
        await this.stock.reverseSale(
          before.id,
          before.items.map((item) => ({
            productId: item.productId,
            productName: item.name,
            quantity: item.quantity,
          })),
          session,
        );
      }
      changedOrder = await this.repo.findById(order.id, session);
      if (changedOrder) {
        await this.outbox.enqueue(
          {
            type: 'order.status_changed',
            aggregateId: changedOrder.id,
            deduplicationKey: `order.status:${changedOrder.id}:${targetStatus}`,
            payload: { status: targetStatus },
          },
          session,
        );
      }
    });
    if (paymentStatus === 'approved' && changedOrder) {
      await this.fiscal.request((changedOrder as OrderDocument).id);
    }
  }

  private async safeFindById(id: string): Promise<OrderDocument | null> {
    if (!Types.ObjectId.isValid(id)) return null;
    return this.repo.findById(id);
  }

  /**
   * Compara-e-troca status e estorna estoque dentro da mesma transação.
   * Repetir exatamente a mesma operação é idempotente; tentar voltar o fluxo
   * ou cancelar um pedido entregue devolve 409.
   */
  private async transitionOrderStatus(
    id: string,
    status: OrderStatus,
  ): Promise<{
    order: OrderDocument;
    beforeStatus: OrderStatus;
    changed: boolean;
  }> {
    if (!Types.ObjectId.isValid(id)) {
      throw new NotFoundException('Pedido não encontrado.');
    }

    return this.tx.run(async (session) => {
      const before = await this.repo.transitionStatus(
        id,
        allowedSourcesFor(status),
        status,
        session,
      );

      if (!before) {
        const current = await this.repo.findById(id, session);
        if (!current) throw new NotFoundException('Pedido não encontrado.');
        if (current.status === status) {
          return {
            order: current,
            beforeStatus: current.status,
            changed: false,
          };
        }
        throw new ConflictException(
          `Transição de ${ORDER_STATUS_LABELS[current.status] ?? current.status} para ${
            ORDER_STATUS_LABELS[status] ?? status
          } não é permitida.`,
        );
      }

      if (status === 'cancelado') {
        await this.stock.reverseSale(
          before.id,
          before.items.map((item) => ({
            productId: item.productId,
            productName: item.name,
            quantity: item.quantity,
          })),
          session,
        );
      }

      const updated = await this.repo.findById(id, session);
      if (!updated) throw new NotFoundException('Pedido não encontrado.');
      await this.outbox.enqueue(
        {
          type: 'order.status_changed',
          aggregateId: updated.id,
          deduplicationKey: `order.status:${updated.id}:${status}`,
          payload: { status },
        },
        session,
      );
      return {
        order: updated,
        beforeStatus: before.status,
        changed: true,
      };
    });
  }
}
