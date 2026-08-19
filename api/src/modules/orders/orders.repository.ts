import { Injectable } from '@nestjs/common';
import { ClientSession } from 'mongoose';
import { ApiEntity } from 'src/common/schema.helpers';
import {
  Order,
  OrderDocument,
  OrderStatus,
  PaymentRail,
  PaymentReconciliationIssue,
  PaymentStatus,
} from './schemas/order.schema';
import { OrderReadRepository } from './order-read.repository';
import { OrderPaymentInitializationRepository } from './order-payment-initialization.repository';
import { OrderRefundRepository } from './order-refund.repository';
import { OrderWriteRepository } from './order-write.repository';

@Injectable()
export class OrdersRepository {
  constructor(
    private readonly reads: OrderReadRepository,
    private readonly paymentInitialization: OrderPaymentInitializationRepository,
    private readonly refunds: OrderRefundRepository,
    private readonly writes: OrderWriteRepository,
  ) {}

  async create(
    data: Partial<Order>,
    session?: ClientSession,
  ): Promise<OrderDocument> {
    return this.writes.create(data, session);
  }

  /**
   * Pedidos "abandonados": criados antes de `cutoff`, ainda não pagos, com
   * e-mail do cliente e sem lembrete enviado. Roda no contexto do tenant.
   */
  findAbandonedUnpaid(cutoff: Date): Promise<OrderDocument[]> {
    return this.reads.findAbandonedUnpaid(cutoff);
  }

  async markRecoverySent(id: string): Promise<void> {
    await this.writes.markRecoverySent(id);
  }

  findAll(): Promise<OrderDocument[]> {
    return this.reads.findAll();
  }

  /**
   * Cursor de exportação: o Mongo entrega um pedido por vez e a projeção evita
   * carregar campos financeiros/operacionais que não pertencem ao CSV.
   */
  streamForExport(tenantId: string): AsyncIterable<OrderDocument> {
    return this.reads.streamForExport(tenantId);
  }

  /** Filtros da listagem admin de pedidos. */
  async findAllPaginated(
    filter: {
      page?: number;
      limit?: number;
      status?: OrderStatus;
      search?: string;
      minTotal?: number;
      maxTotal?: number;
    },
  ): Promise<{ items: ApiEntity<Order>[]; total: number }> {
    return this.reads.findAllPaginated(filter);
  }

  findById(
    id: string,
    session?: ClientSession,
  ): Promise<OrderDocument | null> {
    return this.reads.findById(id, session);
  }

  findByCustomer(customerId: string): Promise<OrderDocument[]> {
    return this.reads.findByCustomer(customerId);
  }

  async findByCustomerPaginated(
    customerId: string,
    page = 1,
    limit = 20,
  ): Promise<{ items: ApiEntity<Order>[]; total: number }> {
    return this.reads.findByCustomerPaginated(customerId, page, limit);
  }

  /**
   * Compara-e-troca do status. Retorna o documento ANTERIOR quando a transição
   * venceu a corrida, ou null quando outro processo já mudou o estado.
   */
  transitionStatus(
    id: string,
    from: OrderStatus[],
    status: OrderStatus,
    session?: ClientSession,
  ): Promise<OrderDocument | null> {
    return this.writes.transitionStatus(id, from, status, session);
  }

  findByGatewayPaymentId(gatewayPaymentId: string): Promise<OrderDocument | null> {
    return this.reads.findByGatewayPaymentId(gatewayPaymentId);
  }

  findByIdempotencyKey(key: string): Promise<OrderDocument | null> {
    return this.reads.findByIdempotencyKey(key);
  }

  /** Toma a saga de criação da cobrança com lease entre múltiplas instâncias. */
  claimPaymentInitialization(
    id: string,
    leaseUntil: Date,
    force = false,
  ): Promise<OrderDocument | null> {
    return this.paymentInitialization.claim(id, leaseUntil, force);
  }

  completePaymentInitialization(
    id: string,
    input: {
      pixCode: string;
      gatewayPaymentId: string | null;
      paymentRail: PaymentRail;
      fallbackUsed: boolean;
      fallbackReason?: string;
    },
  ): Promise<OrderDocument | null> {
    return this.paymentInitialization.complete(id, input);
  }

  failPaymentInitialization(
    id: string,
    message: string,
    nextAttemptAt: Date,
  ): Promise<OrderDocument | null> {
    return this.paymentInitialization.fail(id, message, nextAttemptAt);
  }

  /** Inicializações interrompidas ou falhas cujo backoff venceu. */
  findPaymentInitializationsDue(limit = 25): Promise<OrderDocument[]> {
    return this.paymentInitialization.findDue(limit);
  }

  /**
   * Pagamentos que continuam pendentes e não foram consultados recentemente.
   * Aguarda dois minutos após a criação para privilegiar o webhook normal.
   */
  findPaymentsDueForReconciliation(limit = 50): Promise<OrderDocument[]> {
    return this.paymentInitialization.findReconciliationDue(limit);
  }

  markPaymentChecked(
    id: string,
    checkedAt: Date,
  ): Promise<OrderDocument | null> {
    return this.paymentInitialization.markChecked(id, checkedAt);
  }

  /** Reserva uma tentativa de reembolso com lease distribuído. */
  claimRefund(
    id: string,
    leaseUntil: Date,
  ): Promise<OrderDocument | null> {
    return this.refunds.claim(id, leaseUntil);
  }

  completeRefund(
    id: string,
    gatewayRefundId: string,
  ): Promise<OrderDocument | null> {
    return this.refunds.complete(id, gatewayRefundId);
  }

  failRefund(
    id: string,
    message: string,
    nextAttemptAt: Date,
  ): Promise<OrderDocument | null> {
    return this.refunds.fail(id, message, nextAttemptAt);
  }

  /**
   * Reserva atômica de valor a reembolsar (devolução parcial). O `$expr` no
   * filtro garante que a soma nunca ultrapasse o total do pedido, mesmo com
   * dois operadores reembolsando ao mesmo tempo — o segundo cai fora e recebe
   * 409. Só depois disso o gateway é chamado.
   */
  reserveRefundAmount(id: string, amount: number): Promise<OrderDocument | null> {
    return this.refunds.reserveAmount(id, amount);
  }

  /** Desfaz a reserva quando o gateway recusa o reembolso (rollback). */
  async releaseRefundAmount(id: string, amount: number): Promise<void> {
    await this.refunds.releaseAmount(id, amount);
  }

  /** Anexa uma resolução (devolução/substituição) ao histórico append-only. */
  pushResolution(
    id: string,
    resolution: Record<string, unknown>,
  ): Promise<OrderDocument | null> {
    return this.refunds.pushResolution(id, resolution);
  }

  /** Operações financeiras interrompidas que o worker pode retomar. */
  findRefundsDueForRecovery(limit = 25): Promise<OrderDocument[]> {
    return this.refunds.findDueForRecovery(limit);
  }

  markRefundUnavailable(
    id: string,
    message: string,
  ): Promise<OrderDocument | null> {
    return this.refunds.markUnavailable(id, message);
  }

  /** Busca pelo token público — é o `external_reference` enviado ao gateway. */
  findByAccessToken(
    accessToken: string,
    session?: ClientSession,
  ): Promise<OrderDocument | null> {
    return this.reads.findByAccessToken(accessToken, session);
  }

  /**
   * Aplica uma transição financeira uma única vez. Estados terminais não são
   * sobrescritos por webhooks atrasados ou concorrentes.
   */
  transitionPaymentStatus(
    id: string,
    from: PaymentStatus[],
    paymentStatus: PaymentStatus,
    gatewayPaymentId: string,
    session?: ClientSession,
  ): Promise<OrderDocument | null> {
    return this.writes.transitionPaymentStatus(
      id,
      from,
      paymentStatus,
      gatewayPaymentId,
      session,
    );
  }

  /** Congela a promessa de entrega aceita no pedido. */
  attachPromiseSnapshot(
    id: string,
    snapshot: Record<string, unknown>,
    session?: ClientSession,
  ): Promise<OrderDocument | null> {
    return this.writes.attachPromiseSnapshot(id, snapshot, session);
  }

  /** Confirmação manual de PIX: aprova sem inventar referência de gateway. */
  confirmPaymentManually(
    id: string,
    session?: ClientSession,
  ): Promise<OrderDocument | null> {
    return this.writes.confirmPaymentManually(id, session);
  }

  /** Entregues aguardando o convite para avaliar. */
  findAwaitingReviewInvite(cutoff: Date, limit = 100): Promise<OrderDocument[]> {
    return this.writes.findAwaitingReviewInvite(cutoff, limit);
  }

  async markReviewInviteSent(id: string): Promise<void> {
    await this.writes.markReviewInviteSent(id);
  }

  /** Entregues cujo acúmulo de fidelidade ainda não rodou. */
  findAwaitingLoyaltyAccrual(limit = 100): Promise<OrderDocument[]> {
    return this.writes.findAwaitingLoyaltyAccrual(limit);
  }

  /** Ver `OrderWriteRepository.claimLoyaltyAccrual`. */
  claimLoyaltyAccrual(id: string, session?: ClientSession): Promise<boolean> {
    return this.writes.claimLoyaltyAccrual(id, session);
  }

  claimLoyaltyReversal(id: string, session?: ClientSession): Promise<boolean> {
    return this.writes.claimLoyaltyReversal(id, session);
  }

  /** Devolve o direito de acumular após falha no crédito. */
  async releaseLoyaltyAccrual(id: string): Promise<void> {
    await this.writes.releaseLoyaltyAccrual(id);
  }

  markPaymentReconciliationIssue(
    id: string,
    issue: PaymentReconciliationIssue,
    session?: ClientSession,
  ): Promise<OrderDocument | null> {
    return this.writes.markPaymentReconciliationIssue(id, issue, session);
  }
}
