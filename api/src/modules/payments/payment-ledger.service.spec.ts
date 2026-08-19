import { NotFoundException } from '@nestjs/common';
import type { OperationalMetricsService } from '../observability/operational-metrics.service';
import type { OutboxRepository } from '../outbox/outbox.repository';
import type { PaymentIntentsRepository } from './payment-intents.repository';
import { PaymentLedgerService } from './payment-ledger.service';
import type { PaymentTransactionsRepository } from './payment-transactions.repository';
import type { RefundsRepository } from './refunds.repository';
import type { PaymentIntentDocument } from './schemas/payment-intent.schema';
import type { RefundDocument } from './schemas/refund.schema';

const INTENT = {
  _id: 'intent-1',
  orderId: 'order-1',
  amount: 10_000,
  currency: 'BRL',
  status: 'requires_action',
  rail: null,
} as unknown as PaymentIntentDocument;

const REFUND = {
  _id: 'refund-1',
  intentId: 'intent-1',
  orderId: 'order-1',
  amount: 4_000,
  currency: 'BRL',
  scope: 'partial',
  method: 'gateway',
  status: 'requested',
} as unknown as RefundDocument;

function build() {
  const intents = {
    open: jest.fn().mockResolvedValue({ intent: INTENT, created: true }),
    findById: jest.fn().mockResolvedValue(INTENT),
    findByOrderId: jest.fn().mockResolvedValue(INTENT),
    findUnsettledBetween: jest.fn().mockResolvedValue([]),
    findAwaitingManualConfirmation: jest.fn().mockResolvedValue([]),
    markInitialized: jest.fn().mockResolvedValue({
      ...INTENT,
      status: 'pending',
      rail: 'mercadopago',
    }),
    addPaidAmount: jest.fn().mockResolvedValue(INTENT),
    markTerminal: jest.fn().mockResolvedValue(INTENT),
    addRefundedAmount: jest.fn().mockResolvedValue(INTENT),
    markRefunded: jest.fn().mockResolvedValue(null),
  } as unknown as PaymentIntentsRepository;
  const transactions = {
    record: jest.fn().mockResolvedValue({
      transaction: {
        _id: 'transaction-1',
        rail: 'mercadopago',
        observedAt: new Date('2026-08-19T12:00:00.000Z'),
      },
      created: true,
    }),
    findByIntent: jest.fn().mockResolvedValue([]),
    findByIdempotencyKey: jest.fn().mockResolvedValue(null),
    sumPaidByIntent: jest.fn().mockResolvedValue(10_000),
  } as unknown as PaymentTransactionsRepository;
  const refunds = {
    request: jest.fn().mockResolvedValue({ refund: REFUND, created: true }),
    complete: jest.fn().mockResolvedValue({ ...REFUND, status: 'completed' }),
    fail: jest.fn().mockResolvedValue({ ...REFUND, status: 'failed' }),
    findByOrder: jest.fn().mockResolvedValue([REFUND]),
  } as unknown as RefundsRepository;
  const outbox = {
    enqueue: jest.fn().mockResolvedValue(undefined),
  } as unknown as OutboxRepository;
  const metrics = {
    paymentLedgerWriteFailed: jest.fn(),
    paymentLedgerDivergenceDetected: jest.fn(),
    paymentLedgerManualConfirmationAlerted: jest.fn(),
  } as unknown as OperationalMetricsService;
  const service = new PaymentLedgerService(
    intents,
    transactions,
    refunds,
    outbox,
    metrics,
  );
  return { service, intents, transactions, refunds, outbox, metrics };
}

const CHARGE = {
  orderId: 'order-1',
  outcome: 'paid' as const,
  amount: 10_000,
  source: 'webhook' as const,
  providerPaymentId: 'pay-1',
  providerStatus: 'approved',
  rail: 'mercadopago' as const,
};

describe('PaymentLedgerService.openIntent', () => {
  it('publica o evento apenas quando a intenção nasce, na mesma sessão', async () => {
    const { service, outbox } = build();
    const session = { id: 'session-1' } as never;

    await service.openIntent({ orderId: 'order-1', amount: 10_000 }, session);

    expect(outbox.enqueue).toHaveBeenCalledWith(
      {
        type: 'payment.intent.created',
        aggregateId: 'intent-1',
        deduplicationKey: 'payment.intent.created:intent-1',
        payload: {
          intentId: 'intent-1',
          orderId: 'order-1',
          amount: 10_000,
          currency: 'BRL',
          status: 'requires_action',
        },
      },
      session,
    );
  });

  it('não republica evento no replay do checkout', async () => {
    const { service, intents, outbox } = build();
    (intents.open as jest.Mock).mockResolvedValue({
      intent: INTENT,
      created: false,
    });

    await service.openIntent({ orderId: 'order-1', amount: 10_000 });

    expect(outbox.enqueue).not.toHaveBeenCalled();
  });

  it('propaga a falha: a intenção participa da transação do pedido', async () => {
    const { service, intents } = build();
    (intents.open as jest.Mock).mockRejectedValue(new Error('sem banco'));

    await expect(
      service.openIntent({ orderId: 'order-1', amount: 10_000 }),
    ).rejects.toThrow('sem banco');
  });
});

describe('PaymentLedgerService.markInitialized', () => {
  it('move a intenção para pendente e publica payment.pending', async () => {
    const { service, outbox } = build();

    await service.markInitialized('order-1', 'mercadopago', 'pay-1');

    expect(outbox.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'payment.pending' }),
    );
  });

  it('não publica quando o estado já avançou', async () => {
    const { service, intents, outbox } = build();
    (intents.markInitialized as jest.Mock).mockResolvedValue(null);

    await service.markInitialized('order-1', 'mercadopago', 'pay-1');

    expect(outbox.enqueue).not.toHaveBeenCalled();
  });

  it('não derruba a saga de cobrança quando a escrita falha', async () => {
    const { service, intents, metrics } = build();
    (intents.findByOrderId as jest.Mock).mockRejectedValue(
      new Error('Bearer segredo indisponível'),
    );

    await expect(
      service.markInitialized('order-1', 'mercadopago', 'pay-1'),
    ).resolves.toBeUndefined();
    expect(metrics.paymentLedgerWriteFailed).toHaveBeenCalled();
  });

  it('registra pedido sem intenção sem publicar evento', async () => {
    const { service, intents, outbox } = build();
    (intents.findByOrderId as jest.Mock).mockResolvedValue(null);

    await service.markInitialized('order-1', 'pix_offline', null);

    expect(outbox.enqueue).not.toHaveBeenCalled();
  });
});

describe('PaymentLedgerService.recordCharge', () => {
  it('soma o valor confirmado e publica payment.paid', async () => {
    const { service, intents, outbox } = build();
    const session = { id: 'session-1' } as never;

    await service.recordCharge(CHARGE, session);

    expect(intents.addPaidAmount).toHaveBeenCalledWith(
      'intent-1',
      10_000,
      new Date('2026-08-19T12:00:00.000Z'),
      session,
    );
    expect(outbox.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'payment.paid',
        deduplicationKey: 'payment.paid:transaction-1',
      }),
      session,
    );
  });

  it('webhook repetido não soma valor nem publica evento', async () => {
    const { service, intents, transactions, outbox } = build();
    (transactions.record as jest.Mock).mockResolvedValue({
      transaction: { _id: 'transaction-1' },
      created: false,
    });

    await service.recordCharge(CHARGE);

    expect(intents.addPaidAmount).not.toHaveBeenCalled();
    expect(outbox.enqueue).not.toHaveBeenCalled();
  });

  it('recusa do provedor fecha a intenção como terminal', async () => {
    const { service, intents, outbox } = build();

    await service.recordCharge({ ...CHARGE, outcome: 'failed' });

    expect(intents.markTerminal).toHaveBeenCalledWith(
      'intent-1',
      'failed',
      undefined,
    );
    expect(outbox.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'payment.failed' }),
      undefined,
    );
  });

  it('pedido sem intenção não grava fato órfão', async () => {
    const { service, intents, transactions } = build();
    (intents.findByOrderId as jest.Mock).mockResolvedValue(null);

    await expect(service.recordCharge(CHARGE)).resolves.toBeNull();
    expect(transactions.record).not.toHaveBeenCalled();
  });

  it('propaga a falha para abortar a transação do webhook', async () => {
    const { service, transactions } = build();
    (transactions.record as jest.Mock).mockRejectedValue(new Error('conflito'));

    await expect(service.recordCharge(CHARGE)).rejects.toThrow('conflito');
  });

  it('não expõe PII do comprador no evento externo', async () => {
    const { service, outbox } = build();

    await service.recordCharge(CHARGE);

    const [[event]] = (outbox.enqueue as jest.Mock).mock.calls;
    expect(Object.keys(event.payload as object)).toEqual([
      'intentId',
      'orderId',
      'transactionId',
      'rail',
      'outcome',
      'amount',
      'currency',
    ]);
  });
});

describe('PaymentLedgerService — devoluções', () => {
  const request = {
    orderId: 'order-1',
    amount: 4_000,
    scope: 'partial' as const,
    method: 'gateway' as const,
    reason: 'Flor danificada.',
    idempotencyKey: 'order-resolution:order-1:4000',
  };

  it('abre a devolução com o operador e publica refund.requested', async () => {
    const { service, refunds, outbox } = build();

    await service.requestRefund({ ...request, actor: { sub: 'user-1' } });

    expect(refunds.request).toHaveBeenCalledWith(
      expect.objectContaining({ actorType: 'user', actorId: 'user-1' }),
    );
    expect(outbox.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'refund.requested' }),
    );
  });

  it('saga automática abre a devolução como system', async () => {
    const { service, refunds } = build();

    await service.requestRefund(request);

    expect(refunds.request).toHaveBeenCalledWith(
      expect.objectContaining({ actorType: 'system', actorId: '' }),
    );
  });

  it('pedido sem intenção não abre devolução no ledger', async () => {
    const { service, intents, refunds } = build();
    (intents.findByOrderId as jest.Mock).mockResolvedValue(null);

    await expect(service.requestRefund(request)).resolves.toBeNull();
    expect(refunds.request).not.toHaveBeenCalled();
  });

  it('conclui a devolução somando o valor e publicando o evento', async () => {
    const { service, intents, outbox } = build();

    await service.completeRefund(REFUND, 'refund-gateway-1');

    expect(intents.addRefundedAmount).toHaveBeenCalledWith('intent-1', 4_000);
    expect(outbox.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'refund.completed' }),
    );
  });

  it('conta divergência quando a devolução excede o pago no ledger', async () => {
    const { service, intents, metrics, refunds } = build();
    (intents.addRefundedAmount as jest.Mock).mockResolvedValue(null);

    await service.completeRefund(REFUND, null);

    expect(metrics.paymentLedgerDivergenceDetected).toHaveBeenCalled();
    expect(refunds.complete).toHaveBeenCalled();
  });

  it('ignora conclusão de devolução inexistente ou já encerrada', async () => {
    const { service, refunds, outbox } = build();
    (refunds.complete as jest.Mock).mockResolvedValue(null);

    await service.completeRefund(null, 'refund-1');
    await service.completeRefund(REFUND, 'refund-1');

    expect(outbox.enqueue).not.toHaveBeenCalled();
  });

  it('publica refund.failed sem somar valor devolvido', async () => {
    const { service, intents, outbox } = build();

    await service.failRefund(REFUND, 'gateway recusou');

    expect(intents.addRefundedAmount).not.toHaveBeenCalled();
    expect(outbox.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'refund.failed' }),
    );
  });

  it('ignora falha de devolução inexistente ou já encerrada', async () => {
    const { service, refunds, outbox } = build();
    (refunds.fail as jest.Mock).mockResolvedValue(null);

    await service.failRefund(null, 'erro');
    await service.failRefund(REFUND, 'erro');

    expect(outbox.enqueue).not.toHaveBeenCalled();
  });
});

describe('PaymentLedgerService — leitura', () => {
  it('devolve o extrato completo da intenção', async () => {
    const { service } = build();

    await expect(service.readIntent('507f1f77bcf86cd799439011')).resolves.toEqual({
      paymentIntent: INTENT,
      paymentTransactions: [],
      refunds: [REFUND],
    });
  });

  it('recusa id inválido e pedido sem pagamento', async () => {
    const { service, intents } = build();

    await expect(service.readIntent('nao-e-id')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    (intents.findByOrderId as jest.Mock).mockResolvedValue(null);
    await expect(
      service.readIntentByOrder('507f1f77bcf86cd799439011'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('expõe a soma confirmada e a janela de reconciliação', async () => {
    const { service, intents } = build();
    const from = new Date('2026-08-01T00:00:00.000Z');
    const to = new Date('2026-08-19T00:00:00.000Z');

    await expect(service.sumPaid(INTENT)).resolves.toBe(10_000);
    await service.findUnsettledIntents(from, to, 50);

    expect(intents.findUnsettledBetween).toHaveBeenCalledWith(from, to, 50);
  });

  it('confirmação manual carrega actor, evidência e chave própria', async () => {
    const { service, transactions } = build();

    await service.recordCharge({
      ...CHARGE,
      source: 'manual',
      providerPaymentId: null,
      providerStatus: 'manual_confirmation',
      rail: 'pix_offline',
      actorType: 'user',
      actorId: 'user-1',
      externalId: 'E123',
      evidence: { type: 'bank_statement', reference: 'E123', note: 'ok' },
      idempotencyKey: 'manual:order-1:comando-1',
    });

    expect(transactions.record).toHaveBeenCalledWith(
      expect.objectContaining({
        idempotencyKey: 'manual:order-1:comando-1',
        source: 'manual',
        actorType: 'user',
        actorId: 'user-1',
        externalId: 'E123',
        evidence: { type: 'bank_statement', reference: 'E123', note: 'ok' },
      }),
      undefined,
    );
  });

  it('alerta de conciliação sai uma vez por intenção e conta a métrica', async () => {
    const { service, outbox, metrics } = build();

    await service.flagReconciliationRequired(INTENT, 'pix_offline_awaiting');

    expect(metrics.paymentLedgerManualConfirmationAlerted).toHaveBeenCalled();
    expect(outbox.enqueue).toHaveBeenCalledWith({
      type: 'payment.reconciliation-required',
      aggregateId: 'intent-1',
      deduplicationKey: 'payment.reconciliation-required:intent-1',
      payload: {
        intentId: 'intent-1',
        orderId: 'order-1',
        rail: null,
        status: 'requires_action',
        amount: 10_000,
        currency: 'BRL',
        reason: 'pix_offline_awaiting',
      },
    });
  });

  it('expõe o replay do comando manual e a fila de confirmação', async () => {
    const { service, transactions, intents } = build();
    const from = new Date('2026-08-12T00:00:00.000Z');
    const to = new Date('2026-08-17T00:00:00.000Z');

    await service.findTransaction('manual:order-1:comando-1');
    await service.findAwaitingManualConfirmation(from, to, 50);

    expect(transactions.findByIdempotencyKey).toHaveBeenCalledWith(
      'manual:order-1:comando-1',
      undefined,
    );
    expect(intents.findAwaitingManualConfirmation).toHaveBeenCalledWith(
      from,
      to,
      50,
    );
  });
});
