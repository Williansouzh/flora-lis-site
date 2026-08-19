import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ClientSession, Types } from 'mongoose';
import { OutboxRepository } from '../outbox/outbox.repository';
import { OperationalMetricsService } from '../observability/operational-metrics.service';
import { PaymentIntentsRepository } from './payment-intents.repository';
import { PaymentTransactionsRepository } from './payment-transactions.repository';
import { RefundsRepository } from './refunds.repository';
import {
  PaymentIntentDocument,
  PaymentIntentRail,
} from './schemas/payment-intent.schema';
import {
  PaymentEvidence,
  PaymentTransactionActorType,
  PaymentTransactionDocument,
  PaymentTransactionSource,
  PaymentTransactionStatus,
} from './schemas/payment-transaction.schema';
import {
  RefundDocument,
  RefundLedgerMethod,
  RefundScope,
} from './schemas/refund.schema';

/** A plataforma opera exclusivamente em BRL; o campo existe para o contrato. */
export const LEDGER_CURRENCY = 'BRL';

export interface OpenIntentInput {
  orderId: string;
  amount: number;
}

export interface ChargeObservation {
  orderId: string;
  /** Desfecho traduzido do provedor para o eixo financeiro. */
  outcome: PaymentTransactionStatus;
  amount: number;
  source: PaymentTransactionSource;
  providerPaymentId: string | null;
  providerStatus: string;
  rail: PaymentIntentRail | null;
  observedAt?: Date;
  /** Preenchidos na confirmação manual (D-010); integração não os usa. */
  actorType?: PaymentTransactionActorType;
  actorId?: string;
  externalId?: string | null;
  evidence?: PaymentEvidence | null;
  /** Sobrescreve a chave derivada do provedor (comando manual tem a sua). */
  idempotencyKey?: string;
}

export interface PaymentLedger {
  paymentIntent: PaymentIntentDocument;
  paymentTransactions: PaymentTransactionDocument[];
  refunds: RefundDocument[];
}

export interface RefundRequest {
  orderId: string;
  amount: number;
  scope: RefundScope;
  method: RefundLedgerMethod;
  /** Identidade do operador; ausente = saga automática (`system`). */
  actor?: { sub?: string };
  reason: string;
  /** Chave do comando; o mesmo cancelamento reentrante reabre o mesmo refund. */
  idempotencyKey: string;
}

/**
 * Escrita do ledger financeiro (D-009).
 *
 * Regra de convivência com a projeção legada de `Order`: onde a escrita cabe
 * na MESMA transação do pedido (checkout e confirmação do gateway), uma falha
 * aborta tudo e não existe dupla verdade. Onde a operação já é uma saga com
 * chamada externa (inicialização e reembolso), o ledger é best-effort: ele
 * nunca derruba o fluxo que move dinheiro de verdade, e a divergência fica
 * contável e visível para a reconciliação.
 */
@Injectable()
export class PaymentLedgerService {
  private readonly logger = new Logger(PaymentLedgerService.name);

  constructor(
    private readonly intents: PaymentIntentsRepository,
    private readonly transactions: PaymentTransactionsRepository,
    private readonly refunds: RefundsRepository,
    private readonly outbox: OutboxRepository,
    private readonly metrics: OperationalMetricsService,
  ) {}

  /** Abre a intenção do pedido. Replay devolve a mesma intenção. */
  async openIntent(
    input: OpenIntentInput,
    session?: ClientSession,
  ): Promise<PaymentIntentDocument> {
    const { intent, created } = await this.intents.open(
      {
        orderId: input.orderId,
        idempotencyKey: `order:${input.orderId}`,
        amount: input.amount,
        currency: LEDGER_CURRENCY,
      },
      session,
    );
    if (created) {
      await this.outbox.enqueue(
        {
          type: 'payment.intent.created',
          aggregateId: String(intent._id),
          deduplicationKey: `payment.intent.created:${String(intent._id)}`,
          payload: {
            intentId: String(intent._id),
            orderId: intent.orderId,
            amount: intent.amount,
            currency: intent.currency,
            status: intent.status,
          },
        },
        session,
      );
    }
    return intent;
  }

  /**
   * A instrução de cobrança ficou disponível. Best-effort: a saga de
   * inicialização já persistiu o pixCode e não pode ser desfeita por aqui.
   */
  async markInitialized(
    orderId: string,
    rail: PaymentIntentRail,
    providerPaymentId: string | null,
  ): Promise<void> {
    await this.safe('markInitialized', async () => {
      const intent = await this.intents.findByOrderId(orderId);
      if (!intent) return this.missingIntent('markInitialized', orderId);

      const updated = await this.intents.markInitialized(
        String(intent._id),
        rail,
        providerPaymentId,
      );
      if (!updated) return;

      await this.outbox.enqueue({
        type: 'payment.pending',
        aggregateId: String(updated._id),
        deduplicationKey: `payment.pending:${String(updated._id)}`,
        payload: {
          intentId: String(updated._id),
          orderId: updated.orderId,
          rail: updated.rail,
          amount: updated.amount,
          currency: updated.currency,
        },
      });
    });
  }

  /**
   * Grava o fato de cobrança observado no provedor e move a intenção. Roda na
   * transação do pedido: webhook repetido não soma valor nem publica evento.
   */
  async recordCharge(
    observation: ChargeObservation,
    session?: ClientSession,
  ): Promise<PaymentTransactionDocument | null> {
    const intent = await this.intents.findByOrderId(
      observation.orderId,
      session,
    );
    if (!intent) {
      this.missingIntent('recordCharge', observation.orderId);
      return null;
    }

    const intentId = String(intent._id);
    const { transaction, created } = await this.transactions.record(
      {
        intentId,
        orderId: observation.orderId,
        idempotencyKey:
          observation.idempotencyKey ??
          `${observation.source}:${
            observation.providerPaymentId ?? observation.orderId
          }:${observation.outcome}`,
        status: observation.outcome,
        source: observation.source,
        rail: observation.rail ?? intent.rail,
        providerPaymentId: observation.providerPaymentId,
        providerStatus: observation.providerStatus,
        actorType: observation.actorType ?? 'integration',
        actorId: observation.actorId ?? '',
        externalId: observation.externalId ?? null,
        evidence: observation.evidence ?? null,
        amount: observation.amount,
        currency: LEDGER_CURRENCY,
        observedAt: observation.observedAt ?? new Date(),
      },
      session,
    );
    if (!created) return transaction;

    if (observation.outcome === 'paid') {
      await this.intents.addPaidAmount(
        intentId,
        observation.amount,
        transaction.observedAt,
        session,
      );
    } else {
      await this.intents.markTerminal(intentId, observation.outcome, session);
    }

    await this.outbox.enqueue(
      {
        type: observation.outcome === 'paid' ? 'payment.paid' : 'payment.failed',
        aggregateId: intentId,
        deduplicationKey: `payment.${observation.outcome}:${String(transaction._id)}`,
        payload: {
          intentId,
          orderId: observation.orderId,
          transactionId: String(transaction._id),
          rail: transaction.rail,
          outcome: observation.outcome,
          amount: observation.amount,
          currency: LEDGER_CURRENCY,
        },
      },
      session,
    );
    return transaction;
  }

  /** Abre a devolução pedida. O valor só entra no ledger quando concluída. */
  async requestRefund(request: RefundRequest): Promise<RefundDocument | null> {
    return this.safe('requestRefund', async () => {
      const intent = await this.intents.findByOrderId(request.orderId);
      if (!intent) return this.missingIntent('requestRefund', request.orderId);

      const { refund, created } = await this.refunds.request({
        intentId: String(intent._id),
        orderId: request.orderId,
        idempotencyKey: request.idempotencyKey,
        scope: request.scope,
        method: request.method,
        amount: request.amount,
        currency: LEDGER_CURRENCY,
        actorType: request.actor ? 'user' : 'system',
        actorId: request.actor?.sub ?? '',
        reason: request.reason,
      });
      if (created) {
        await this.outbox.enqueue({
          type: 'refund.requested',
          aggregateId: String(refund._id),
          deduplicationKey: `refund.requested:${String(refund._id)}`,
          payload: this.refundPayload(refund),
        });
      }
      return refund;
    });
  }

  /**
   * Devolução confirmada. A soma é condicional (`refund <= paid`); recusa não
   * apaga o fato — a devolução é concluída e a divergência fica visível.
   */
  async completeRefund(
    refund: RefundDocument | null,
    providerRefundId: string | null,
  ): Promise<void> {
    if (!refund) return;
    await this.safe('completeRefund', async () => {
      const settled = await this.intents.addRefundedAmount(
        refund.intentId,
        refund.amount,
      );
      if (!settled) {
        this.divergence(
          `devolução acima do valor pago no ledger (pedido ${refund.orderId}).`,
        );
      }

      const completed = await this.refunds.complete(
        String(refund._id),
        providerRefundId,
      );
      if (!completed) return;

      await this.intents.markRefunded(completed.intentId);
      await this.outbox.enqueue({
        type: 'refund.completed',
        aggregateId: String(completed._id),
        deduplicationKey: `refund.completed:${String(completed._id)}`,
        payload: this.refundPayload(completed),
      });
    });
  }

  /** Devolução recusada pelo gateway: nada entra no saldo devolvido. */
  async failRefund(
    refund: RefundDocument | null,
    message: string,
  ): Promise<void> {
    if (!refund) return;
    await this.safe('failRefund', async () => {
      const failed = await this.refunds.fail(String(refund._id), message);
      if (!failed) return;

      await this.outbox.enqueue({
        type: 'refund.failed',
        aggregateId: String(failed._id),
        deduplicationKey: `refund.failed:${String(failed._id)}`,
        payload: this.refundPayload(failed),
      });
    });
  }

  findIntentById(id: string): Promise<PaymentIntentDocument | null> {
    return this.intents.findById(id);
  }

  findIntentByOrder(orderId: string): Promise<PaymentIntentDocument | null> {
    return this.intents.findByOrderId(orderId);
  }

  /** Extrato completo de uma intenção: fatos de cobrança e devoluções. */
  async ledgerOf(intent: PaymentIntentDocument): Promise<PaymentLedger> {
    const [paymentTransactions, refunds] = await Promise.all([
      this.transactions.findByIntent(String(intent._id)),
      this.refunds.findByOrder(intent.orderId),
    ]);
    return { paymentIntent: intent, paymentTransactions, refunds };
  }

  /** Leitura admin por id da intenção. */
  async readIntent(id: string): Promise<PaymentLedger> {
    const intent = Types.ObjectId.isValid(id)
      ? await this.intents.findById(id)
      : null;
    if (!intent) throw new NotFoundException('Pagamento não encontrado.');
    return this.ledgerOf(intent);
  }

  /** Leitura admin pelo pedido — o caminho usado pela tela de pedidos. */
  async readIntentByOrder(orderId: string): Promise<PaymentLedger> {
    const intent = await this.intents.findByOrderId(orderId);
    if (!intent) throw new NotFoundException('Pagamento não encontrado.');
    return this.ledgerOf(intent);
  }

  /** Replay de comando: o fato já registrado com esta chave, se existir. */
  findTransaction(
    idempotencyKey: string,
    session?: ClientSession,
  ): Promise<PaymentTransactionDocument | null> {
    return this.transactions.findByIdempotencyKey(idempotencyKey, session);
  }

  /** PIX da loja pendente há mais tempo do que o aceitável. */
  findAwaitingManualConfirmation(
    from: Date,
    to: Date,
    limit: number,
  ): Promise<PaymentIntentDocument[]> {
    return this.intents.findAwaitingManualConfirmation(from, to, limit);
  }

  /**
   * Sinaliza que uma cobrança precisa de decisão humana. A chave de
   * deduplicação é a intenção: o alerta sai uma vez, não a cada varredura.
   */
  async flagReconciliationRequired(
    intent: PaymentIntentDocument,
    reason: string,
  ): Promise<void> {
    await this.safe('flagReconciliationRequired', async () => {
      this.metrics.paymentLedgerManualConfirmationAlerted();
      await this.outbox.enqueue({
        type: 'payment.reconciliation-required',
        aggregateId: String(intent._id),
        deduplicationKey: `payment.reconciliation-required:${String(intent._id)}`,
        payload: {
          intentId: String(intent._id),
          orderId: intent.orderId,
          rail: intent.rail,
          status: intent.status,
          amount: intent.amount,
          currency: intent.currency,
          reason,
        },
      });
    });
  }

  /** Intenções sem desfecho dentro da janela de reconciliação. */
  findUnsettledIntents(
    from: Date,
    to: Date,
    limit: number,
  ): Promise<PaymentIntentDocument[]> {
    return this.intents.findUnsettledBetween(from, to, limit);
  }

  /** Soma confirmada das transactions — base da reconciliação. */
  sumPaid(intent: PaymentIntentDocument): Promise<number> {
    return this.transactions.sumPaidByIntent(String(intent._id));
  }

  /** Divergência entre ledger e projeção legada: contável e auditável. */
  divergence(message: string): void {
    this.metrics.paymentLedgerDivergenceDetected();
    this.logger.error(`Ledger divergente: ${message}`);
  }

  private refundPayload(refund: RefundDocument): Record<string, unknown> {
    return {
      refundId: String(refund._id),
      intentId: refund.intentId,
      orderId: refund.orderId,
      amount: refund.amount,
      currency: refund.currency,
      scope: refund.scope,
      method: refund.method,
      status: refund.status,
    };
  }

  private missingIntent(operation: string, orderId: string): null {
    this.logger.warn(
      `Ledger ${operation}: pedido ${orderId} não possui intenção de pagamento.`,
    );
    return null;
  }

  /**
   * Envelope das escritas best-effort. Uma falha aqui é contada e registrada,
   * mas não propaga para o fluxo financeiro legado.
   */
  private async safe<T>(
    operation: string,
    run: () => Promise<T>,
  ): Promise<T | null> {
    try {
      return await run();
    } catch (err) {
      this.metrics.paymentLedgerWriteFailed();
      this.logger.error(`Ledger ${operation}: ${this.safeError(err)}`);
      return null;
    }
  }

  private safeError(err: unknown): string {
    const message = err instanceof Error ? err.message : 'Erro desconhecido.';
    return message.replace(/Bearer\s+\S+/gi, 'Bearer [redacted]').slice(0, 500);
  }
}
