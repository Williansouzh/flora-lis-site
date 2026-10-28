import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import type { TransactionRunner } from 'src/common/transaction.runner';
import type { AuditService } from '../audit/audit.service';
import type { FiscalService } from '../fiscal/fiscal.service';
import type { OutboxRepository } from '../outbox/outbox.repository';
import type { PaymentLedgerService } from '../payments/payment-ledger.service';
import type { DeliveryCapacityService } from '../delivery-capacity/delivery-capacity.service';
import type { FulfillmentService } from '../fulfillment/fulfillment.service';
import type { StockService } from '../stock/stock.service';
import type { StateTransitionsRepository } from '../state-transitions/state-transitions.repository';
import type { OrderRefundService } from './order-refund.service';
import type { SettingsService } from '../settings/settings.service';
import { OrderStatusService } from './order-status.service';
import { allowedSourcesFor } from './order-status.constants';
import type { OrdersRepository } from './orders.repository';
import type { OrderDocument } from './schemas/order.schema';

const ID = '507f1f77bcf86cd799439011';
const ORDER = {
  id: ID,
  accessToken: 'access-token',
  customerName: 'Ana',
  status: 'pendente',
  paymentStatus: 'pending',
  total: 15000,
  items: [{ productId: 'p1', name: 'Rosas', quantity: 2 }],
} as unknown as OrderDocument;

function build(order: OrderDocument = ORDER) {
  const repo = {
    findById: jest.fn().mockResolvedValue(order),
    findByAccessToken: jest.fn().mockResolvedValue(order),
    transitionStatus: jest.fn().mockResolvedValue(order),
    transitionPaymentStatus: jest.fn().mockResolvedValue(true),
    confirmPaymentManually: jest.fn().mockResolvedValue(order),
    markPaymentReconciliationIssue: jest.fn().mockResolvedValue(undefined),
    findRefundsDueForRecovery: jest.fn().mockResolvedValue([]),
  } as unknown as OrdersRepository;
  const stock = { reverseSale: jest.fn().mockResolvedValue(undefined) } as unknown as StockService;
  const tx = {
    run: jest.fn().mockImplementation((fn: (session?: undefined) => unknown) => fn(undefined)),
  } as unknown as TransactionRunner;
  const audit = { record: jest.fn().mockResolvedValue(undefined) } as unknown as AuditService;
  const outbox = { enqueue: jest.fn().mockResolvedValue(undefined) } as unknown as OutboxRepository;
  const fiscal = { request: jest.fn().mockResolvedValue(undefined) } as unknown as FiscalService;
  const refunds = {
    ensureFullRefund: jest.fn().mockResolvedValue(false),
    safeRefundError: jest.fn((error: unknown) => (error as Error).message),
  } as unknown as OrderRefundService;
  const transitions = {
    findByIdempotencyKey: jest.fn().mockResolvedValue(null),
    create: jest.fn().mockResolvedValue({ id: 'transition-1' }),
  } as unknown as StateTransitionsRepository;
  const ledger = {
    recordCharge: jest
      .fn()
      .mockResolvedValue({ _id: 'transaction-1', intentId: 'intent-1' }),
    findTransaction: jest.fn().mockResolvedValue(null),
  } as unknown as PaymentLedgerService;
  const deliveryCapacity = {
    releaseForOrder: jest.fn().mockResolvedValue(undefined),
  } as unknown as DeliveryCapacityService;
  const fulfillments = {
    findByOrder: jest
      .fn()
      .mockResolvedValue({ _id: 'fulfillment-1', state: 'unassigned', method: 'entrega' }),
    transition: jest.fn().mockResolvedValue({ state: 'scheduled' }),
  } as unknown as FulfillmentService;
  const settings = {
    getSettings: jest.fn().mockResolvedValue({ bouquetApprovalEnabled: false }),
  } as unknown as SettingsService;
  const service = new OrderStatusService(
    repo,
    stock,
    tx,
    audit,
    outbox,
    fiscal,
    refunds,
    transitions,
    ledger,
    deliveryCapacity,
    fulfillments,
    settings,
  );
  return {
    service,
    settings,
    ledger,
    deliveryCapacity,
    fulfillments,
    repo,
    stock,
    audit,
    outbox,
    fiscal,
    refunds,
    transitions,
    tx,
  };
}

describe('OrderStatusService.updateStatus', () => {
  it('rejeita ID inválido e cancelamento de pedido entregue', async () => {
    const invalid = build();
    await expect(invalid.service.updateStatus('invalid', 'confirmado'))
      .rejects.toBeInstanceOf(NotFoundException);

    const delivered = build({ ...ORDER, status: 'entregue' } as OrderDocument);
    await expect(delivered.service.updateStatus(ID, 'cancelado'))
      .rejects.toBeInstanceOf(ConflictException);
    expect(delivered.stock.reverseSale).not.toHaveBeenCalled();
  });

  it('transição válida grava outbox e auditoria', async () => {
    const { service, repo, audit, outbox, transitions } = build();
    (repo.findById as jest.Mock).mockResolvedValue({ ...ORDER, status: 'confirmado' });

    const result = await service.updateStatus(ID, 'confirmado');

    expect(result.status).toBe('confirmado');
    expect(repo.transitionStatus).toHaveBeenCalledWith(
      ID, ['pendente'], 'confirmado', undefined,
    );
    expect(outbox.enqueue).toHaveBeenCalledWith(expect.objectContaining({
      deduplicationKey: `order.status:${ID}:confirmado`,
    }), undefined);
    expect(transitions.create).toHaveBeenCalledWith(expect.objectContaining({
      aggregateType: 'order',
      aggregateId: ID,
      fromState: 'pendente',
      toState: 'confirmado',
      idempotencyKey: 'legacy:order-status:confirmado',
    }), undefined);
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({
      action: 'order.status_changed', changedFields: ['status'],
    }));
  });

  it('retry da mesma transição é idempotente e não audita novamente', async () => {
    const current = { ...ORDER, status: 'confirmado' } as OrderDocument;
    const { service, repo, audit, outbox } = build(current);
    (repo.transitionStatus as jest.Mock).mockResolvedValue(null);

    await expect(service.updateStatus(ID, 'confirmado')).resolves.toBe(current);
    expect(audit.record).not.toHaveBeenCalled();
    expect(outbox.enqueue).not.toHaveBeenCalled();
  });

  it('transição regressiva falha sem efeito lateral', async () => {
    const current = { ...ORDER, status: 'em_entrega' } as OrderDocument;
    const { service, repo, stock, outbox } = build(current);
    (repo.transitionStatus as jest.Mock).mockResolvedValue(null);

    await expect(service.updateStatus(ID, 'confirmado'))
      .rejects.toBeInstanceOf(ConflictException);
    expect(stock.reverseSale).not.toHaveBeenCalled();
    expect(outbox.enqueue).not.toHaveBeenCalled();
  });

  it('cancelamento estorna itens uma vez dentro da transação', async () => {
    const cancelled = { ...ORDER, status: 'cancelado' } as OrderDocument;
    const { service, repo, stock } = build();
    (repo.findById as jest.Mock)
      .mockResolvedValueOnce(ORDER)
      .mockResolvedValueOnce(cancelled);

    await service.updateStatus(ID, 'cancelado');

    expect(stock.reverseSale).toHaveBeenCalledWith(ID, [
      { productId: 'p1', productName: 'Rosas', quantity: 2 },
    ], undefined);
  });

  it('reembolso concluído com cancelamento local falho abre reconciliação', async () => {
    const paid = { ...ORDER, paymentStatus: 'approved' } as OrderDocument;
    const { service, repo, refunds } = build(paid);
    (refunds.ensureFullRefund as jest.Mock).mockResolvedValue(true);
    (repo.transitionStatus as jest.Mock).mockRejectedValue(new Error('mongo unavailable'));

    await expect(service.updateStatus(ID, 'cancelado')).rejects.toThrow('mongo unavailable');
    expect(repo.markPaymentReconciliationIssue).toHaveBeenCalledWith(
      ID, 'refund_completed_order_not_cancelled',
    );
  });

  it('exige expectedState e idempotencyKey juntos no contrato novo', async () => {
    const { service } = build();

    await expect(service.updateStatus(
      ID,
      'confirmado',
      undefined,
      undefined,
      { expectedState: 'pendente' },
    )).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.updateStatus(
      ID,
      'confirmado',
      undefined,
      undefined,
      { idempotencyKey: 'command-1' },
    )).rejects.toBeInstanceOf(BadRequestException);
  });

  it('aplica expectedState e publica evento versionado sem PII', async () => {
    const { service, repo, outbox, transitions } = build();
    (repo.findById as jest.Mock).mockResolvedValue({
      ...ORDER,
      status: 'confirmado',
    });
    const actor = {
      sub: '507f1f77bcf86cd799439099',
      email: 'operador@example.com',
      name: 'Operador',
      role: 'gerente',
    } as const;

    await service.updateStatus(ID, 'confirmado', actor, '127.0.0.1', {
      expectedState: 'pendente',
      idempotencyKey: 'command-1',
      reason: 'Pagamento conferido',
      correlationId: 'request-1',
    });

    expect(repo.transitionStatus).toHaveBeenCalledWith(
      ID,
      ['pendente'],
      'confirmado',
      undefined,
    );
    expect(transitions.create).toHaveBeenCalledWith(expect.objectContaining({
      expectedState: 'pendente',
      actorType: 'user',
      actorId: actor.sub,
      actorRole: 'gerente',
      reason: 'Pagamento conferido',
      correlationId: 'request-1',
    }), undefined);
    const versionedEvent = (outbox.enqueue as jest.Mock).mock.calls.find(
      ([input]) => input.type === 'order.state-transitioned',
    )?.[0];
    expect(versionedEvent.payload).toEqual({
      eventVersion: 1,
      orderId: ID,
      fromState: 'pendente',
      toState: 'confirmado',
      actor: { type: 'user', id: actor.sub, role: 'gerente' },
      reason: 'Pagamento conferido',
      correlationId: 'request-1',
      idempotencyKey: 'command-1',
    });
    expect(JSON.stringify(versionedEvent)).not.toContain(actor.email);
  });

  it('replay da mesma chave não repete CAS, outbox, estoque ou auditoria', async () => {
    const current = { ...ORDER, status: 'confirmado' } as OrderDocument;
    const { service, repo, transitions, outbox, stock, audit } = build(current);
    (transitions.findByIdempotencyKey as jest.Mock).mockResolvedValue({
      aggregateType: 'order',
      aggregateId: ID,
      fromState: 'pendente',
      toState: 'confirmado',
      expectedState: 'pendente',
      idempotencyKey: 'command-1',
      reason: '',
      actorType: 'system',
      actorId: '',
    });

    await expect(service.updateStatus(
      ID,
      'confirmado',
      undefined,
      undefined,
      { expectedState: 'pendente', idempotencyKey: 'command-1' },
    )).resolves.toBe(current);
    expect(repo.transitionStatus).not.toHaveBeenCalled();
    expect(transitions.create).not.toHaveBeenCalled();
    expect(outbox.enqueue).not.toHaveBeenCalled();
    expect(stock.reverseSale).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('rejeita expectedState perdido na corrida e reuso divergente da chave', async () => {
    const current = { ...ORDER, status: 'em_preparo' } as OrderDocument;
    const lost = build(current);
    (lost.repo.transitionStatus as jest.Mock).mockResolvedValue(null);

    await expect(lost.service.updateStatus(
      ID,
      'confirmado',
      undefined,
      undefined,
      { expectedState: 'pendente', idempotencyKey: 'command-lost' },
    )).rejects.toBeInstanceOf(ConflictException);
    expect(lost.transitions.create).not.toHaveBeenCalled();
    expect(lost.outbox.enqueue).not.toHaveBeenCalled();

    const reused = build(current);
    (reused.transitions.findByIdempotencyKey as jest.Mock).mockResolvedValue({
      fromState: 'pendente',
      toState: 'confirmado',
      expectedState: 'pendente',
      idempotencyKey: 'same-key',
      reason: '',
      actorType: 'system',
      actorId: '',
    });
    await expect(reused.service.updateStatus(
      ID,
      'em_preparo',
      undefined,
      undefined,
      { expectedState: 'confirmado', idempotencyKey: 'same-key' },
    )).rejects.toThrow(/outro comando/i);
  });

  it('cancelamento com expectedState desatualizado nem chega ao reembolso', async () => {
    const { service, repo, refunds } = build(
      { ...ORDER, status: 'em_preparo', paymentStatus: 'approved' } as OrderDocument,
    );

    await expect(service.updateStatus(ID, 'cancelado', undefined, undefined, {
      expectedState: 'pendente',
      idempotencyKey: 'command-cancel',
    })).rejects.toThrow(/Em preparo.*Cancelado/);
    // Reembolsar antes de saber se o cancelamento vale seria dinheiro devolvido
    // sem pedido cancelado.
    expect(refunds.ensureFullRefund).not.toHaveBeenCalled();
    expect(repo.transitionStatus).not.toHaveBeenCalled();
  });

  it('expectedState que não é origem válida do alvo vira conflito, não CAS', async () => {
    const { service, repo, transitions } = build(
      { ...ORDER, status: 'em_preparo' } as OrderDocument,
    );

    // 'em_preparo' vem DEPOIS de 'confirmado': não há transição a tentar.
    await expect(service.updateStatus(ID, 'confirmado', undefined, undefined, {
      expectedState: 'em_preparo',
      idempotencyKey: 'command-invalid-source',
    })).rejects.toBeInstanceOf(ConflictException);
    expect(repo.transitionStatus).not.toHaveBeenCalled();
    expect(transitions.create).not.toHaveBeenCalled();
  });

  it('usa a mesma sessão para CAS, trilha e ambas as outboxes', async () => {
    const { service, repo, transitions, outbox, tx } = build();
    const session = { id: 'session-1' } as never;
    (tx.run as jest.Mock).mockImplementation(
      (fn: (value: unknown) => unknown) => fn(session),
    );
    (repo.findById as jest.Mock).mockResolvedValue({
      ...ORDER,
      status: 'confirmado',
    });

    await service.updateStatus(ID, 'confirmado');

    expect(repo.transitionStatus).toHaveBeenCalledWith(
      ID,
      ['pendente'],
      'confirmado',
      session,
    );
    expect(transitions.create).toHaveBeenCalledWith(
      expect.any(Object),
      session,
    );
    expect(outbox.enqueue).toHaveBeenCalledTimes(2);
    expect((outbox.enqueue as jest.Mock).mock.calls.every(
      ([, usedSession]) => usedSession === session,
    )).toBe(true);
  });
});

describe('OrderStatusService — aprovação do buquê', () => {
  const PREPARING = { ...ORDER, status: 'em_preparo', origin: 'online' } as unknown as OrderDocument;
  const enable = (settings: SettingsService, extra: Record<string, unknown> = {}) =>
    (settings.getSettings as jest.Mock).mockResolvedValue({ bouquetApprovalEnabled: true, ...extra });

  it('ligada, segura o despacho sem foto e não chega ao CAS', async () => {
    const { service, settings, repo } = build(PREPARING);
    enable(settings, { bouquetApprovalWindowMinutes: 15, bouquetApprovalOnTimeout: 'hold' });

    await expect(service.updateStatus(ID, 'em_entrega')).rejects.toThrow(/foto do buquê/);
    expect(repo.transitionStatus).not.toHaveBeenCalled();
  });

  it('ligada, recusa pedido inexistente antes de avaliar a foto', async () => {
    const { service, settings, repo } = build(PREPARING);
    enable(settings);
    (repo.findById as jest.Mock).mockResolvedValue(null);

    await expect(service.updateStatus(ID, 'entregue')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('ligada, libera o despacho depois da aprovação', async () => {
    const approved = {
      ...PREPARING,
      bouquetPreviews: [{
        photoUrl: '/uploads/b.webp',
        state: 'approved',
        sentAt: new Date(),
        expiresAt: new Date(Date.now() + 60_000),
        onTimeout: 'ship',
      }],
    } as unknown as OrderDocument;
    const { service, settings, repo } = build(approved);
    enable(settings);
    (repo.transitionStatus as jest.Mock).mockResolvedValue({ ...approved, status: 'em_entrega' });

    await service.updateStatus(ID, 'em_entrega');
    expect(repo.transitionStatus).toHaveBeenCalledWith(
      ID, expect.any(Array), 'em_entrega', undefined,
    );
  });
});

describe('OrderStatusService.updateStatusByGatewayReference', () => {
  it('ignora referência inexistente e replay do mesmo estado financeiro', async () => {
    const missing = build();
    (missing.repo.findByAccessToken as jest.Mock).mockResolvedValue(null);
    await missing.service.updateStatusByGatewayReference('none', 'approved', 'pay-1', 15000);
    expect(missing.repo.transitionPaymentStatus).not.toHaveBeenCalled();

    const replay = build({ ...ORDER, paymentStatus: 'approved' } as OrderDocument);
    await replay.service.updateStatusByGatewayReference('access', 'approved', 'pay-1', 15000);
    expect(replay.repo.transitionPaymentStatus).not.toHaveBeenCalled();
  });

  it('rejeita valor divergente e regressão de estado terminal', async () => {
    const mismatch = build();
    await expect(mismatch.service.updateStatusByGatewayReference(
      'access', 'approved', 'pay-1', 14999,
    )).rejects.toBeInstanceOf(ConflictException);

    const terminal = build({ ...ORDER, paymentStatus: 'rejected' } as OrderDocument);
    await expect(terminal.service.updateStatusByGatewayReference(
      'access', 'approved', 'pay-1', 15000,
    )).rejects.toBeInstanceOf(ConflictException);
  });

  it('aprovação confirma, cria outbox e solicita fiscal após commit', async () => {
    const confirmed = { ...ORDER, status: 'confirmado', paymentStatus: 'approved' } as OrderDocument;
    const { service, repo, outbox, fiscal, stock } = build();
    (repo.findById as jest.Mock).mockResolvedValue(confirmed);

    await service.updateStatusByGatewayReference('access', 'approved', 'pay-1', 15000);

    expect(outbox.enqueue).toHaveBeenCalledWith(expect.objectContaining({
      payload: { status: 'confirmado' },
    }), undefined);
    expect(fiscal.request).toHaveBeenCalledWith(ID);
    expect(stock.reverseSale).not.toHaveBeenCalled();
  });

  it('rejeição cancela e devolve estoque sem solicitar fiscal', async () => {
    const cancelled = { ...ORDER, status: 'cancelado', paymentStatus: 'rejected' } as OrderDocument;
    const { service, repo, stock, fiscal } = build();
    (repo.findById as jest.Mock).mockResolvedValue(cancelled);

    await service.updateStatusByGatewayReference('access', 'rejected', 'pay-1', 15000);

    expect(stock.reverseSale).toHaveBeenCalledTimes(1);
    expect(fiscal.request).not.toHaveBeenCalled();
  });

  it.each([
    ['approved', 'cancelado', 'approved_after_order_cancelled'],
    ['rejected', 'em_preparo', 'payment_failed_after_fulfillment_started'],
  ] as const)('preserva operação humana e sinaliza %s/%s', async (
    paymentStatus, currentStatus, issue,
  ) => {
    const { service, repo, outbox } = build();
    (repo.transitionStatus as jest.Mock).mockResolvedValue(null);
    (repo.findById as jest.Mock).mockResolvedValue({ ...ORDER, status: currentStatus });

    await service.updateStatusByGatewayReference(
      'access', paymentStatus, 'pay-1', 15000,
    );

    expect(repo.markPaymentReconciliationIssue).toHaveBeenCalledWith(
      ID, issue, undefined,
    );
    expect(outbox.enqueue).not.toHaveBeenCalled();
  });

  it('webhook reentregue reusa a transição já registrada em vez de repetir o CAS', async () => {
    const confirmed = { ...ORDER, status: 'confirmado', paymentStatus: 'approved' } as OrderDocument;
    const { service, repo, transitions, outbox, fiscal } = build();
    (repo.findById as jest.Mock).mockResolvedValue(confirmed);
    (transitions.findByIdempotencyKey as jest.Mock).mockResolvedValue({
      fromState: 'pendente',
      toState: 'confirmado',
      expectedState: 'pendente',
      idempotencyKey: 'gateway:pay-1:confirmado',
      reason: 'payment_approved',
      actorType: 'integration',
      actorId: 'payment-gateway',
    });

    await service.updateStatusByGatewayReference('access', 'approved', 'pay-1', 15000);

    expect(transitions.findByIdempotencyKey).toHaveBeenCalledWith(
      'order', ID, 'gateway:pay-1:confirmado', undefined,
    );
    // A transição já existe: nada de CAS, trilha nova ou evento duplicado.
    expect(repo.transitionStatus).not.toHaveBeenCalled();
    expect(transitions.create).not.toHaveBeenCalled();
    expect(outbox.enqueue).not.toHaveBeenCalled();
    expect(fiscal.request).toHaveBeenCalledWith(ID);
  });

  it('CAS financeiro perdido não altera pedido', async () => {
    const { service, repo, outbox } = build();
    (repo.transitionPaymentStatus as jest.Mock).mockResolvedValue(false);

    await service.updateStatusByGatewayReference('access', 'approved', 'pay-1', 15000);

    expect(repo.transitionStatus).not.toHaveBeenCalled();
    expect(outbox.enqueue).not.toHaveBeenCalled();
  });
});

describe('OrderStatusService.recoverRefundCancellations', () => {
  it('continua o lote quando um pedido falha', async () => {
    const { service, repo, refunds } = build();
    (repo.findRefundsDueForRecovery as jest.Mock).mockResolvedValue([
      { ...ORDER, id: 'invalid-1' }, { ...ORDER, id: 'invalid-2' },
    ]);
    (refunds.safeRefundError as jest.Mock).mockReturnValue('invalid');

    await expect(service.recoverRefundCancellations(2)).resolves.toBeUndefined();
    expect(repo.findRefundsDueForRecovery).toHaveBeenCalledWith(2);
    expect(refunds.safeRefundError).toHaveBeenCalledTimes(2);
  });
});

describe('allowedSourcesFor', () => {
  it('permite cancelamento antes da entrega e somente avanço monotônico', () => {
    expect(allowedSourcesFor('cancelado')).toEqual([
      'pendente', 'confirmado', 'em_preparo', 'em_entrega',
    ]);
    expect(allowedSourcesFor('entregue')).toEqual([
      'pendente', 'confirmado', 'em_preparo', 'em_entrega',
    ]);
    expect(allowedSourcesFor('pendente')).toEqual([]);
    expect(allowedSourcesFor('desconhecido' as never)).toEqual([]);
  });

  it('grava o fato de cobrança na mesma transação do CAS financeiro', async () => {
    const { service, ledger } = build();

    await service.updateStatusByGatewayReference('access', 'approved', 'pay-1', 15000);

    expect(ledger.recordCharge).toHaveBeenCalledWith(
      {
        orderId: ID,
        outcome: 'paid',
        amount: 15000,
        source: 'webhook',
        providerPaymentId: 'pay-1',
        providerStatus: 'approved',
        rail: 'mercadopago',
      },
      undefined,
    );
  });

  it.each([
    ['rejected' as const, 'failed'],
    ['cancelled' as const, 'cancelled'],
  ])('traduz %s do gateway para o eixo financeiro', async (status, outcome) => {
    const { service, ledger } = build();

    await service.updateStatusByGatewayReference('access', status, 'pay-1', 15000);

    expect(ledger.recordCharge).toHaveBeenCalledWith(
      expect.objectContaining({ outcome }),
      undefined,
    );
  });

  it('CAS financeiro perdido não grava fato no ledger', async () => {
    const { service, repo, ledger } = build();
    (repo.transitionPaymentStatus as jest.Mock).mockResolvedValue(false);

    await service.updateStatusByGatewayReference('access', 'approved', 'pay-1', 15000);

    expect(ledger.recordCharge).not.toHaveBeenCalled();
  });
});

describe('OrderStatusService.confirmPixPaymentManually', () => {
  const ACTOR = {
    sub: 'user-1',
    email: 'operador@example.com',
    name: 'Operador',
    role: 'gerente',
    tenantId: 'tenant-1',
  } as const;
  const COMMAND = {
    amount: 15000,
    externalId: 'E1234567890',
    evidence: {
      type: 'bank_statement' as const,
      reference: 'E1234567890',
      note: 'extrato conferido',
    },
    receivedAt: new Date('2026-08-19T12:00:00.000Z'),
    idempotencyKey: 'comando-1',
  };
  const PIX_ORDER = {
    ...ORDER,
    paymentRail: 'pix_offline',
  } as unknown as OrderDocument;

  it('confirma o recebimento, grava o fato manual e avança o pedido', async () => {
    const { service, repo, ledger, audit, fiscal } = build(PIX_ORDER);

    const confirmed = await service.confirmPixPaymentManually(
      ID,
      COMMAND,
      ACTOR,
      '127.0.0.1',
    );

    expect(confirmed).toBeDefined();
    expect(repo.confirmPaymentManually).toHaveBeenCalledWith(ID, undefined);
    expect(ledger.recordCharge).toHaveBeenCalledWith(
      expect.objectContaining({
        orderId: ID,
        outcome: 'paid',
        source: 'manual',
        rail: 'pix_offline',
        providerPaymentId: null,
        actorType: 'user',
        actorId: 'user-1',
        externalId: 'E1234567890',
        idempotencyKey: `manual:${ID}:comando-1`,
      }),
      undefined,
    );
    expect(repo.transitionStatus).toHaveBeenCalledWith(
      ID,
      ['pendente'],
      'confirmado',
      undefined,
    );
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'payment.confirmed_manually',
        actor: ACTOR,
        ip: '127.0.0.1',
      }),
    );
    expect(fiscal.request).toHaveBeenCalled();
  });

  it('publica o evento externo sem a observação livre do operador', async () => {
    const { service, outbox } = build(PIX_ORDER);

    await service.confirmPixPaymentManually(ID, COMMAND, ACTOR);

    const event = (outbox.enqueue as jest.Mock).mock.calls
      .map(([value]) => value as { type: string; payload: Record<string, unknown> })
      .find((value) => value.type === 'payment.confirmed-manually');
    expect(event?.payload).toEqual({
      orderId: ID,
      intentId: 'intent-1',
      transactionId: 'transaction-1',
      amount: 15000,
      currency: 'BRL',
      rail: 'pix_offline',
      actorRole: 'gerente',
      evidenceType: 'bank_statement',
      hasExternalId: true,
    });
    expect(JSON.stringify(event?.payload)).not.toContain('extrato conferido');
  });

  it('recusa confirmar manualmente cobrança do gateway', async () => {
    const { service, repo } = build({
      ...ORDER,
      paymentRail: 'mercadopago',
    } as unknown as OrderDocument);

    await expect(
      service.confirmPixPaymentManually(ID, COMMAND, ACTOR),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(repo.confirmPaymentManually).not.toHaveBeenCalled();
  });

  it('recusa valor diferente do total do pedido', async () => {
    const { service, repo } = build(PIX_ORDER);

    await expect(
      service.confirmPixPaymentManually(
        ID,
        { ...COMMAND, amount: 14000 },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(repo.confirmPaymentManually).not.toHaveBeenCalled();
  });

  it('recusa pedido inexistente', async () => {
    const { service, repo } = build(PIX_ORDER);
    (repo.findById as jest.Mock).mockResolvedValue(null);

    await expect(
      service.confirmPixPaymentManually(ID, COMMAND, ACTOR),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('replay do mesmo comando não credita nem audita de novo', async () => {
    const { service, repo, ledger, audit, fiscal } = build(PIX_ORDER);
    (repo.confirmPaymentManually as jest.Mock).mockResolvedValue(null);
    (ledger.findTransaction as jest.Mock).mockResolvedValue({
      _id: 'transaction-1',
    });

    await expect(
      service.confirmPixPaymentManually(ID, COMMAND, ACTOR),
    ).resolves.toBeDefined();
    expect(ledger.recordCharge).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
    expect(fiscal.request).not.toHaveBeenCalled();
  });

  it('recusa segunda confirmação vinda de outro comando', async () => {
    const { service, repo, ledger } = build(PIX_ORDER);
    (repo.confirmPaymentManually as jest.Mock).mockResolvedValue(null);
    (ledger.findTransaction as jest.Mock).mockResolvedValue(null);

    await expect(
      service.confirmPixPaymentManually(ID, COMMAND, ACTOR),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('pedido já adiantado mantém o status operacional e confirma o pagamento', async () => {
    const { service, repo, ledger, audit } = build({
      ...PIX_ORDER,
      status: 'em_preparo',
    } as unknown as OrderDocument);
    (repo.transitionStatus as jest.Mock).mockResolvedValue(null);

    await expect(
      service.confirmPixPaymentManually(ID, COMMAND, ACTOR),
    ).resolves.toBeDefined();
    expect(ledger.recordCharge).toHaveBeenCalled();
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'payment.confirmed_manually' }),
    );
  });

  it('sem data informada e sem intenção no ledger, o evento sai sem referências', async () => {
    const { service, ledger, outbox } = build(PIX_ORDER);
    (ledger.recordCharge as jest.Mock).mockResolvedValue(null);

    await service.confirmPixPaymentManually(
      ID,
      {
        ...COMMAND,
        receivedAt: null,
        externalId: null,
        evidence: { type: 'operator_statement', reference: '', note: '' },
      },
      ACTOR,
    );

    expect(ledger.recordCharge).toHaveBeenCalledWith(
      expect.objectContaining({ observedAt: undefined, externalId: null }),
      undefined,
    );
    const event = (outbox.enqueue as jest.Mock).mock.calls
      .map(([value]) => value as { type: string; payload: Record<string, unknown> })
      .find((value) => value.type === 'payment.confirmed-manually');
    expect(event?.payload).toEqual(
      expect.objectContaining({
        intentId: null,
        transactionId: null,
        hasExternalId: false,
        evidenceType: 'operator_statement',
      }),
    );
  });

  it('mover o pedido sincroniza a execução no mesmo commit', async () => {
    const { service, fulfillments } = build();

    await service.updateStatus(ID, 'em_preparo');

    expect(fulfillments.transition).toHaveBeenCalledWith(
      'fulfillment-1',
      expect.objectContaining({
        targetState: 'scheduled',
        idempotencyKey: `order-status:${ID}:em_preparo`,
        actorType: 'system',
      }),
      undefined,
    );
  });

  it('execução fora de sincronia não derruba a venda', async () => {
    const { service, fulfillments } = build();
    (fulfillments.transition as jest.Mock).mockRejectedValue(
      new Error('transição inválida'),
    );

    await expect(service.updateStatus(ID, 'em_preparo')).resolves.toBeDefined();
  });

  it('retirada não é empurrada para saída de entrega', async () => {
    const { service, fulfillments } = build({
      ...ORDER,
      status: 'em_preparo',
    } as unknown as OrderDocument);
    (fulfillments.findByOrder as jest.Mock).mockResolvedValue({
      _id: 'fulfillment-1',
      state: 'scheduled',
      method: 'retirada',
    });

    await service.updateStatus(ID, 'em_entrega');

    expect(fulfillments.transition).not.toHaveBeenCalled();
  });
});


/*
 * O pedido pode sumir entre uma leitura e a seguinte (exclusão administrativa,
 * troca de tenant no meio do caminho). Em todas as etapas o serviço falha
 * fechado com 404 em vez de seguir com um documento nulo.
 */
describe('OrderStatusService: pedido some no meio da operação', () => {
  const RECORDED = {
    fromState: 'pendente',
    toState: 'confirmado',
    expectedState: 'pendente',
    idempotencyKey: 'command-1',
    reason: '',
    actorType: 'system',
    actorId: '',
  };

  it('cancelamento não encontra o pedido antes de tocar em reembolso', async () => {
    const { service, repo, refunds } = build();
    (repo.findById as jest.Mock).mockResolvedValue(null);

    await expect(service.updateStatus(ID, 'cancelado'))
      .rejects.toBeInstanceOf(NotFoundException);
    expect(refunds.ensureFullRefund).not.toHaveBeenCalled();
  });

  it('replay registrado sem pedido correspondente', async () => {
    const { service, repo, transitions } = build();
    (transitions.findByIdempotencyKey as jest.Mock).mockResolvedValue(RECORDED);
    (repo.findById as jest.Mock).mockResolvedValue(null);

    await expect(service.updateStatus(ID, 'confirmado', undefined, undefined, {
      expectedState: 'pendente',
      idempotencyKey: 'command-1',
    })).rejects.toBeInstanceOf(NotFoundException);
  });

  it('comando implícito não confere a assinatura do replay', async () => {
    const { service, repo, transitions } = build();
    // Sem idempotencyKey o comando é implícito (chave legada): repetir a
    // transição devolve o pedido em vez de acusar reuso divergente da chave.
    (transitions.findByIdempotencyKey as jest.Mock).mockResolvedValue({
      ...RECORDED,
      idempotencyKey: 'legacy:order-status:confirmado',
      actorType: 'user',
      actorId: 'outro-operador',
    });

    await expect(service.updateStatus(ID, 'confirmado')).resolves.toBeDefined();
    expect(repo.transitionStatus).not.toHaveBeenCalled();
  });

  it('webhook replay sem pedido correspondente', async () => {
    const { service, repo, transitions } = build();
    (transitions.findByIdempotencyKey as jest.Mock).mockResolvedValue({
      ...RECORDED,
      idempotencyKey: 'gateway:pay-1:confirmado',
      reason: 'payment_approved',
      actorType: 'integration',
      actorId: 'payment-gateway',
    });
    (repo.findById as jest.Mock).mockResolvedValue(null);

    await expect(
      service.updateStatusByGatewayReference('access', 'approved', 'pay-1', 15000),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('origem inválida sem pedido correspondente', async () => {
    const { service, repo } = build();
    (repo.findById as jest.Mock).mockResolvedValue(null);

    await expect(service.updateStatus(ID, 'confirmado', undefined, undefined, {
      expectedState: 'em_preparo',
      idempotencyKey: 'command-invalid-source',
    })).rejects.toBeInstanceOf(NotFoundException);
  });

  it('CAS perdido sem pedido correspondente', async () => {
    const { service, repo } = build();
    (repo.transitionStatus as jest.Mock).mockResolvedValue(null);
    (repo.findById as jest.Mock).mockResolvedValue(null);

    await expect(service.updateStatus(ID, 'confirmado'))
      .rejects.toBeInstanceOf(NotFoundException);
  });

  it('CAS aplicado, mas a releitura não encontra o pedido', async () => {
    const { service, repo, transitions } = build();
    (repo.findById as jest.Mock).mockResolvedValue(null);

    await expect(service.updateStatus(ID, 'confirmado'))
      .rejects.toBeInstanceOf(NotFoundException);
    // A trilha só é gravada com o pedido em mãos.
    expect(transitions.create).not.toHaveBeenCalled();
  });

  it('confirmação manual de Pix com id que não é ObjectId', async () => {
    const { service, repo } = build();

    await expect(service.confirmPixPaymentManually(
      'nao-e-um-id',
      {
        amount: 15000,
        externalId: null,
        evidence: { type: 'bank_statement', reference: 'E1', note: '' },
        receivedAt: new Date('2026-08-19T12:00:00.000Z'),
        idempotencyKey: 'comando-1',
      },
      { sub: 'u1', email: 'op@example.com', name: 'Op', role: 'gerente' } as never,
    )).rejects.toBeInstanceOf(NotFoundException);
    expect(repo.findById).not.toHaveBeenCalled();
  });

  it('pedido sem fulfillment não tenta sincronizar entrega', async () => {
    const { service, fulfillments } = build();
    (fulfillments.findByOrder as jest.Mock).mockResolvedValue(null);

    await expect(service.updateStatus(ID, 'em_preparo')).resolves.toBeDefined();
    expect(fulfillments.transition).not.toHaveBeenCalled();
  });
});
