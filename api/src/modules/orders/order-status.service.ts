import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ClientSession, Types } from 'mongoose';
import { TransactionRunner } from 'src/common/transaction.runner';
import type { AuthenticatedUser } from 'src/common/roles';
import { AuditService } from '../audit/audit.service';
import { StockService } from '../stock/stock.service';
import { OutboxRepository } from '../outbox/outbox.repository';
import { PaymentLedgerService } from '../payments/payment-ledger.service';
import { DeliveryCapacityService } from '../delivery-capacity/delivery-capacity.service';
import { FulfillmentService } from '../fulfillment/fulfillment.service';
import { FULFILLMENT_STATE_BY_ORDER_STATUS } from '../fulfillment/fulfillment-states';
import type {
  PaymentEvidence,
  PaymentTransactionStatus,
} from '../payments/schemas/payment-transaction.schema';
import { FiscalService } from '../fiscal/fiscal.service';
import { SettingsService } from '../settings/settings.service';
import { bouquetDispatchBlocker } from './bouquet-approval.rules';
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
import { StateTransitionsRepository } from '../state-transitions/state-transitions.repository';
import type {
  StateTransitionActorType,
  StateTransitionDocument,
} from '../state-transitions/schemas/state-transition.schema';

export interface OrderTransitionOptions {
  expectedState?: OrderStatus;
  idempotencyKey?: string;
  reason?: string;
  correlationId?: string;
}

/** Comando de confirmação humana de PIX offline (D-010). */
export interface ManualPaymentConfirmation {
  /** Valor recebido, em centavos. Precisa bater com o total do pedido. */
  amount: number;
  /** Referência do banco (E2E, comprovante). Nunca a chave Pix da loja. */
  externalId: string | null;
  evidence: PaymentEvidence;
  /** Quando o dinheiro entrou, se o operador souber. */
  receivedAt: Date | null;
  /** Chave do comando: reenvio do mesmo formulário não confirma duas vezes. */
  idempotencyKey: string;
}

interface OrderTransitionCommand {
  targetState: OrderStatus;
  expectedState: OrderStatus | null;
  idempotencyKey: string;
  reason: string;
  correlationId: string;
  actorType: StateTransitionActorType;
  actorId: string;
  actorRole: string;
  explicit: boolean;
}

/** Tradução do status do gateway para o desfecho do eixo financeiro. */
const CHARGE_OUTCOMES: Record<
  Exclude<PaymentStatus, 'pending'>,
  PaymentTransactionStatus
> = {
  approved: 'paid',
  rejected: 'failed',
  cancelled: 'cancelled',
};

type OrderTransitionResult =
  | {
      kind: 'changed' | 'replayed';
      order: OrderDocument;
      beforeStatus: OrderStatus;
    }
  | { kind: 'conflict'; order: OrderDocument };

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
    private readonly transitions: StateTransitionsRepository,
    private readonly ledger: PaymentLedgerService,
    private readonly deliveryCapacity: DeliveryCapacityService,
    private readonly fulfillments: FulfillmentService,
    private readonly settings: SettingsService,
  ) {}

  async updateStatus(
    id: string,
    status: OrderStatus,
    actor?: AuthenticatedUser,
    ip?: string,
    options: OrderTransitionOptions = {},
  ): Promise<OrderDocument> {
    if (!Types.ObjectId.isValid(id)) {
      throw new NotFoundException('Pedido não encontrado.');
    }
    const command = this.userCommand(status, actor, options);
    const replay = await this.recordedReplay(id, command);
    if (replay) return replay;
    if (status === 'em_entrega' || status === 'entregue') {
      await this.assertBouquetCleared(id, status);
    }

    let hasConfirmedRefund = false;
    if (status === 'cancelado') {
      const current = await this.safeFindById(id);
      if (!current) throw new NotFoundException('Pedido não encontrado.');
      if (current.status === 'entregue') {
        throw new ConflictException(
          'Pedido entregue não pode ser cancelado automaticamente.',
        );
      }
      if (
        command.expectedState &&
        current.status !== command.expectedState
      ) {
        throw this.transitionConflict(current.status, status);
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
      transition = await this.transitionOrderStatus(id, command);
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
    if (transition.kind === 'replayed') return transition.order;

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

      /*
       * Fato financeiro na MESMA transação do compare-and-swap: entrega
       * repetida do webhook não soma valor nem publica evento duas vezes, e
       * uma falha de escrita aborta tudo em vez de criar dupla verdade.
       */
      await this.ledger.recordCharge(
        {
          orderId: order.id as string,
          outcome: CHARGE_OUTCOMES[paymentStatus],
          amount: Math.round(transactionAmount),
          source: 'webhook',
          providerPaymentId: gatewayPaymentId,
          providerStatus: paymentStatus,
          rail: 'mercadopago',
        },
        session,
      );

      const targetStatus: OrderStatus =
        paymentStatus === 'approved' ? 'confirmado' : 'cancelado';
      const transition = await this.applyOrderTransition(
        order.id,
        {
          targetState: targetStatus,
          expectedState: 'pendente',
          idempotencyKey: `gateway:${gatewayPaymentId}:${targetStatus}`,
          reason: `payment_${paymentStatus}`,
          correlationId: gatewayPaymentId,
          actorType: 'integration',
          actorId: 'payment-gateway',
          actorRole: '',
          explicit: true,
        },
        session,
      );

      // O pagamento pode chegar quando um operador já avançou/cancelou o
      // pedido. O estado financeiro é preservado para reconciliação, mas o
      // webhook não sobrescreve a operação humana.
      if (transition.kind === 'conflict') {
        const current = transition.order;
        if (
          current.status === 'cancelado' &&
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
      changedOrder = transition.order;
    });
    if (paymentStatus === 'approved' && changedOrder) {
      await this.fiscal.request((changedOrder as OrderDocument).id);
    }
  }

  /**
   * Confirmação manual de PIX (D-010). Gerar o BR Code NÃO paga nada: só este
   * comando — autorizado, auditado e idempotente — move o eixo financeiro sem
   * provedor. O eixo operacional só avança se o pedido ainda estiver pendente;
   * operador que já adiantou o preparo não é puxado de volta.
   */
  async confirmPixPaymentManually(
    orderId: string,
    input: ManualPaymentConfirmation,
    actor: AuthenticatedUser,
    ip?: string,
  ): Promise<OrderDocument> {
    const order = await this.safeFindById(orderId);
    if (!order) throw new NotFoundException('Pedido não encontrado.');
    if (order.paymentRail !== 'pix_offline') {
      throw new ConflictException(
        'Somente cobrança Pix da própria loja pode ser confirmada manualmente.',
      );
    }
    if (input.amount !== order.total) {
      throw new ConflictException(
        'O valor confirmado diverge do total do pedido.',
      );
    }

    const ledgerKey = `manual:${orderId}:${input.idempotencyKey}`;
    let replayed = false;

    const confirmed = await this.tx.run(async (session) => {
      const changed = await this.repo.confirmPaymentManually(orderId, session);
      if (!changed) {
        // Só é replay se o fato tiver a MESMA chave de comando; caso
        // contrário outra confirmação já venceu e este comando é um erro.
        const previous = await this.ledger.findTransaction(ledgerKey, session);
        if (!previous) {
          throw new ConflictException(
            'O pagamento deste pedido já foi confirmado.',
          );
        }
        const current = await this.repo.findById(orderId, session);
        if (!current) throw new NotFoundException('Pedido não encontrado.');
        replayed = true;
        return current;
      }

      const transaction = await this.ledger.recordCharge(
        {
          orderId,
          outcome: 'paid',
          amount: input.amount,
          source: 'manual',
          providerPaymentId: null,
          providerStatus: 'manual_confirmation',
          rail: 'pix_offline',
          observedAt: input.receivedAt ?? undefined,
          actorType: 'user',
          actorId: actor.sub,
          externalId: input.externalId,
          evidence: input.evidence,
          idempotencyKey: ledgerKey,
        },
        session,
      );

      await this.outbox.enqueue(
        {
          type: 'payment.confirmed-manually',
          aggregateId: orderId,
          deduplicationKey: `payment.confirmed-manually:${ledgerKey}`,
          payload: {
            orderId,
            intentId: transaction?.intentId ?? null,
            transactionId: transaction ? String(transaction._id) : null,
            amount: input.amount,
            currency: 'BRL',
            rail: 'pix_offline',
            actorRole: actor.role,
            evidenceType: input.evidence.type,
            hasExternalId: Boolean(input.externalId),
          },
        },
        session,
      );

      const transition = await this.applyOrderTransition(
        orderId,
        {
          targetState: 'confirmado',
          expectedState: 'pendente',
          idempotencyKey: `manual-payment:${input.idempotencyKey}`,
          reason: 'payment_confirmed_manually',
          correlationId: input.idempotencyKey,
          actorType: 'user',
          actorId: actor.sub,
          actorRole: actor.role,
          explicit: true,
        },
        session,
      );
      if (transition.kind === 'conflict') {
        // Pagamento confirmado é fato; o pedido apenas já estava adiante.
        this.logger.warn(
          `Pedido ${orderId}: pagamento confirmado manualmente com o pedido em "${transition.order.status}"; status operacional preservado.`,
        );
        return transition.order;
      }
      return transition.order;
    });

    if (replayed) return confirmed;

    await this.audit.record({
      action: 'payment.confirmed_manually',
      actor,
      ip,
      entity: 'order',
      entityId: orderId,
      changedFields: ['paymentStatus'],
      summary: `Pedido de ${confirmed.customerName}: recebimento Pix confirmado manualmente (${input.evidence.type}).`,
    });
    await this.fiscal.request(confirmed.id);
    return confirmed;
  }

  /**
   * Mantém a execução em sincronia quando o operador move o PEDIDO pela tela
   * atual. Não projeta de volta — a origem da mudança já é o pedido — e não
   * derruba a venda: execução divergente é um problema menor do que pedido que
   * não avança.
   */
  private async syncFulfillment(
    order: OrderDocument,
    status: OrderStatus,
    session?: ClientSession,
  ): Promise<void> {
    const targetState = FULFILLMENT_STATE_BY_ORDER_STATUS[status];
    if (!targetState) return;
    try {
      const fulfillment = await this.fulfillments.findByOrder(
        order.id as string,
      );
      if (!fulfillment || fulfillment.state === targetState) return;
      if (
        targetState === 'out_for_delivery' &&
        fulfillment.method !== 'entrega'
      ) {
        return;
      }
      await this.fulfillments.transition(
        String(fulfillment._id),
        {
          targetState,
          idempotencyKey: `order-status:${order.id as string}:${status}`,
          reason: `order_${status}`,
          actorType: 'system',
          actorId: '',
          actorRole: '',
        },
        session,
      );
    } catch (err) {
      this.logger.warn(
        `Pedido ${order.id}: execução não acompanhou "${status}": ${
          err instanceof Error ? err.message : 'erro desconhecido'
        }`,
      );
    }
  }

  /**
   * Com a aprovação do buquê ligada, o pedido online só sai da loja depois
   * que o comprador aprovou a foto, o prazo venceu no modo "seguir" ou a loja
   * liberou. Vale para a troca manual e para o despacho pela execução.
   */
  private async assertBouquetCleared(
    id: string,
    target: OrderStatus,
  ): Promise<void> {
    const settings = await this.settings.getSettings();
    if (settings.bouquetApprovalEnabled !== true) return;
    const order = await this.safeFindById(id);
    if (!order) throw new NotFoundException('Pedido não encontrado.');
    const blocker = bouquetDispatchBlocker(
      order,
      target,
      {
        enabled: true,
        windowMinutes: settings.bouquetApprovalWindowMinutes ?? 10,
        onTimeout: settings.bouquetApprovalOnTimeout === 'hold' ? 'hold' : 'ship',
      },
      new Date(),
    );
    if (blocker) throw new ConflictException(blocker);
  }

  private async safeFindById(id: string): Promise<OrderDocument | null> {
    if (!Types.ObjectId.isValid(id)) return null;
    return this.repo.findById(id);
  }

  /** Aplica CAS, fato de transição e outbox dentro da mesma transação. */
  private async transitionOrderStatus(
    id: string,
    command: OrderTransitionCommand,
  ): Promise<Extract<OrderTransitionResult, { kind: 'changed' | 'replayed' }>> {
    const result = await this.tx.run((session) =>
      this.applyOrderTransition(id, command, session),
    );
    if (result.kind === 'conflict') {
      throw this.transitionConflict(result.order.status, command.targetState);
    }
    return result;
  }

  private async applyOrderTransition(
    id: string,
    command: OrderTransitionCommand,
    session?: ClientSession,
  ): Promise<OrderTransitionResult> {
    const recorded = await this.transitions.findByIdempotencyKey(
      'order',
      id,
      command.idempotencyKey,
      session,
    );
    if (recorded) {
      this.assertReplayMatches(recorded, command);
      const order = await this.repo.findById(id, session);
      if (!order) throw new NotFoundException('Pedido não encontrado.');
      return {
        kind: 'replayed',
        order,
        beforeStatus: recorded.fromState as OrderStatus,
      };
    }

    const allowedSources = allowedSourcesFor(command.targetState);
    if (
      command.expectedState &&
      !allowedSources.includes(command.expectedState)
    ) {
      const current = await this.repo.findById(id, session);
      if (!current) throw new NotFoundException('Pedido não encontrado.');
      return { kind: 'conflict', order: current };
    }
    const sources = command.expectedState
      ? [command.expectedState]
      : allowedSources;
    const before = await this.repo.transitionStatus(
      id,
      sources,
      command.targetState,
      session,
    );

    if (!before) {
      const current = await this.repo.findById(id, session);
      if (!current) throw new NotFoundException('Pedido não encontrado.');
      if (!command.explicit && current.status === command.targetState) {
        return {
          kind: 'replayed',
          order: current,
          beforeStatus: current.status,
        };
      }
      return { kind: 'conflict', order: current };
    }

    if (command.targetState === 'cancelado') {
      // A vaga volta para a fila: pedido cancelado não segura horário.
      await this.deliveryCapacity.releaseForOrder(before.id as string, session);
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
    await this.transitions.create(
      {
        aggregateType: 'order',
        aggregateId: updated.id,
        fromState: before.status,
        toState: command.targetState,
        expectedState: command.expectedState,
        idempotencyKey: command.idempotencyKey,
        commandVersion: 'state-transition/v1',
        actorType: command.actorType,
        actorId: command.actorId,
        actorRole: command.actorRole,
        reason: command.reason,
        correlationId: command.correlationId,
      },
      session,
    );
    await this.syncFulfillment(updated, command.targetState, session);
    await this.outbox.enqueue(
      {
        type: 'order.status_changed',
        aggregateId: updated.id,
        deduplicationKey: `order.status:${updated.id}:${command.targetState}`,
        payload: { status: command.targetState },
      },
      session,
    );
    await this.outbox.enqueue(
      {
        type: 'order.state-transitioned',
        aggregateId: updated.id,
        deduplicationKey:
          `order.state-transitioned:${updated.id}:${command.idempotencyKey}`,
        payload: {
          eventVersion: 1,
          orderId: updated.id,
          fromState: before.status,
          toState: command.targetState,
          actor: {
            type: command.actorType,
            id: command.actorId,
            role: command.actorRole,
          },
          reason: command.reason,
          correlationId: command.correlationId,
          idempotencyKey: command.idempotencyKey,
        },
      },
      session,
    );
    return { kind: 'changed', order: updated, beforeStatus: before.status };
  }

  private async recordedReplay(
    id: string,
    command: OrderTransitionCommand,
  ): Promise<OrderDocument | null> {
    const recorded = await this.transitions.findByIdempotencyKey(
      'order',
      id,
      command.idempotencyKey,
    );
    if (!recorded) return null;
    this.assertReplayMatches(recorded, command);
    const order = await this.repo.findById(id);
    if (!order) throw new NotFoundException('Pedido não encontrado.');
    return order;
  }

  private userCommand(
    status: OrderStatus,
    actor: AuthenticatedUser | undefined,
    options: OrderTransitionOptions,
  ): OrderTransitionCommand {
    const explicit = Object.values(options).some(
      (value) => value !== undefined,
    );
    const idempotencyKey = options.idempotencyKey?.trim();
    if (explicit && (!options.expectedState || !idempotencyKey)) {
      throw new BadRequestException(
        'expectedState e idempotencyKey são obrigatórios no comando de transição.',
      );
    }
    return {
      targetState: status,
      expectedState: explicit ? (options.expectedState ?? null) : null,
      idempotencyKey:
        idempotencyKey ?? `legacy:order-status:${status}`,
      reason: options.reason?.trim() ?? '',
      correlationId: options.correlationId?.trim() ?? idempotencyKey ?? '',
      actorType: actor ? 'user' : 'system',
      actorId: actor?.sub ?? '',
      actorRole: actor?.role ?? '',
      explicit,
    };
  }

  private assertReplayMatches(
    recorded: StateTransitionDocument,
    command: OrderTransitionCommand,
  ): void {
    if (!command.explicit) return;
    if (
      recorded.toState !== command.targetState ||
      recorded.expectedState !== command.expectedState ||
      recorded.reason !== command.reason ||
      recorded.actorType !== command.actorType ||
      recorded.actorId !== command.actorId
    ) {
      throw new ConflictException(
        'Idempotency key já utilizada por outro comando de transição.',
      );
    }
  }

  private transitionConflict(
    from: OrderStatus,
    to: OrderStatus,
  ): ConflictException {
    return new ConflictException(
      `Transição de ${ORDER_STATUS_LABELS[from] ?? from} para ${
        ORDER_STATUS_LABELS[to] ?? to
      } não é permitida.`,
    );
  }
}
