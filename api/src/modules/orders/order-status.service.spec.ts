import { ConflictException, NotFoundException } from '@nestjs/common';
import type { TransactionRunner } from 'src/common/transaction.runner';
import type { AuditService } from '../audit/audit.service';
import type { FiscalService } from '../fiscal/fiscal.service';
import type { OutboxRepository } from '../outbox/outbox.repository';
import type { StockService } from '../stock/stock.service';
import type { OrderRefundService } from './order-refund.service';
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
  const service = new OrderStatusService(repo, stock, tx, audit, outbox, fiscal, refunds);
  return { service, repo, stock, audit, outbox, fiscal, refunds };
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
    const { service, repo, audit, outbox } = build();
    (repo.findById as jest.Mock).mockResolvedValue({ ...ORDER, status: 'confirmado' });

    const result = await service.updateStatus(ID, 'confirmado');

    expect(result.status).toBe('confirmado');
    expect(repo.transitionStatus).toHaveBeenCalledWith(
      ID, ['pendente'], 'confirmado', undefined,
    );
    expect(outbox.enqueue).toHaveBeenCalledWith(expect.objectContaining({
      deduplicationKey: `order.status:${ID}:confirmado`,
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
});
