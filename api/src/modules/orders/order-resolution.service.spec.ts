import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { OrderResolutionService } from './order-resolution.service';
import type { OrdersRepository } from './orders.repository';
import type { MercadoPagoService } from '../payments/mercadopago.service';
import type { PaymentLedgerService } from '../payments/payment-ledger.service';
import type { SettingsService } from '../settings/settings.service';
import type { StockService } from '../stock/stock.service';
import type { AuditService } from '../audit/audit.service';
import type { OrderDocument } from './schemas/order.schema';

const OID = '507f1f77bcf86cd799439011';
const ACTOR = { sub: 'u1', email: 'op@loja.com', name: 'Op', role: 'gerente' as const };

function makeOrder(over: Partial<OrderDocument> = {}): OrderDocument {
  return {
    id: OID,
    customerName: 'Ana',
    total: 10000,
    refundedAmount: 0,
    paymentStatus: 'approved',
    paymentRail: 'pix_offline',
    gatewayPaymentId: null,
    items: [
      { productId: 'p1', name: 'Rosas', quantity: 2, unitPrice: 5000, unitCost: 0 },
    ],
    ...over,
  } as unknown as OrderDocument;
}

function build(order: OrderDocument) {
  const repo = {
    findById: jest.fn().mockResolvedValue(order),
    reserveRefundAmount: jest
      .fn()
      .mockImplementation((_id: string, amount: number) =>
        Promise.resolve(makeOrder({ refundedAmount: order.refundedAmount + amount })),
      ),
    releaseRefundAmount: jest.fn().mockResolvedValue(undefined),
    pushResolution: jest.fn().mockResolvedValue(makeOrder()),
  } as unknown as OrdersRepository;
  const mp = {
    refundPaymentPartial: jest
      .fn()
      .mockResolvedValue({ refundId: 'R1', status: 'approved', amount: 3000 }),
  } as unknown as MercadoPagoService;
  const settings = {
    getMercadoPagoAccessToken: jest.fn().mockResolvedValue('TOKEN'),
  } as unknown as SettingsService;
  const stock = {
    restock: jest.fn().mockResolvedValue({ product: { name: 'Rosas' } }),
    adjust: jest.fn().mockResolvedValue({ product: { name: 'Lírios' } }),
  } as unknown as StockService;
  const audit = { record: jest.fn().mockResolvedValue(undefined) } as unknown as AuditService;
  const ledger = {
    requestRefund: jest.fn().mockResolvedValue({ _id: 'refund-1' }),
    completeRefund: jest.fn().mockResolvedValue(undefined),
    failRefund: jest.fn().mockResolvedValue(undefined),
  } as unknown as PaymentLedgerService;
  const service = new OrderResolutionService(
    repo, mp, settings, stock, audit, ledger,
  );
  return { service, repo, mp, settings, stock, audit, ledger };
}

describe('OrderResolutionService.refund', () => {
  it.each([0, -1, 1.5])('recusa valor inválido: %s', async (amount) => {
    const { service, repo } = build(makeOrder());
    await expect(service.refund(OID, { amount, reason: 'teste' }, ACTOR))
      .rejects.toBeInstanceOf(BadRequestException);
    expect(repo.reserveRefundAmount).not.toHaveBeenCalled();
  });

  it('recusa reembolso sem pagamento aprovado', async () => {
    const { service } = build(makeOrder({ paymentStatus: 'pending' }));
    await expect(
      service.refund(OID, { amount: 1000, reason: 'teste' }, ACTOR),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('recusa valor acima do disponível', async () => {
    const { service } = build(makeOrder({ refundedAmount: 8000 }));
    await expect(
      service.refund(OID, { amount: 5000, reason: 'teste' }, ACTOR),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('reembolso manual (Pix offline) não chama o gateway', async () => {
    const { service, mp, repo } = build(makeOrder());
    await service.refund(OID, { amount: 3000, reason: 'atraso' }, ACTOR);
    expect(mp.refundPaymentPartial).not.toHaveBeenCalled();
    expect(repo.pushResolution).toHaveBeenCalledWith(
      OID,
      expect.objectContaining({ type: 'refund', method: 'manual', amount: 3000 }),
    );
  });

  it('reembolso via gateway chama o MP e grava o refundId', async () => {
    const { service, mp, repo } = build(
      makeOrder({ paymentRail: 'mercadopago', gatewayPaymentId: 'MP1' }),
    );
    await service.refund(OID, { amount: 3000, reason: 'defeito' }, ACTOR);
    expect(mp.refundPaymentPartial).toHaveBeenCalledWith('TOKEN', 'MP1', 3000, expect.any(String));
    expect(repo.pushResolution).toHaveBeenCalledWith(
      OID,
      expect.objectContaining({ method: 'gateway', gatewayRefundId: 'R1' }),
    );
  });

  it('gateway recusado: desfaz a reserva e propaga erro', async () => {
    const { service, mp, repo } = build(
      makeOrder({ paymentRail: 'mercadopago', gatewayPaymentId: 'MP1' }),
    );
    (mp.refundPaymentPartial as jest.Mock).mockRejectedValue(new Error('recusado'));
    await expect(
      service.refund(OID, { amount: 3000, reason: 'x' }, ACTOR),
    ).rejects.toBeInstanceOf(BadGatewayException);
    expect(repo.releaseRefundAmount).toHaveBeenCalledWith(OID, 3000);
    expect(repo.pushResolution).not.toHaveBeenCalled();
  });

  it('devolve item ao estoque quando restock=true', async () => {
    const { service, stock } = build(makeOrder());
    await service.refund(
      OID,
      { amount: 5000, reason: 'devolvido', items: [{ productId: 'p1', quantity: 1 }], restock: true },
      ACTOR,
    );
    expect(stock.restock).toHaveBeenCalledWith('p1', 1, expect.any(String), 'op@loja.com');
  });

  it('recusa item devolvido que não está no pedido', async () => {
    const { service } = build(makeOrder());
    await expect(
      service.refund(
        OID,
        { amount: 1000, reason: 'x', items: [{ productId: 'zzz', quantity: 1 }], restock: true },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it.each([0, -1, 1.5, 3])('recusa quantidade devolvida inválida: %s', async (quantity) => {
    const { service } = build(makeOrder());
    await expect(service.refund(
      OID,
      { amount: 1000, reason: 'x', items: [{ productId: 'p1', quantity }] },
      ACTOR,
    )).rejects.toBeInstanceOf(BadRequestException);
  });

  it('recusa quando outra operação consumiu o saldo antes da reserva', async () => {
    const { service, repo, mp } = build(makeOrder());
    (repo.reserveRefundAmount as jest.Mock).mockResolvedValue(null);

    await expect(service.refund(OID, { amount: 3000, reason: 'x' }, ACTOR))
      .rejects.toBeInstanceOf(ConflictException);
    expect(mp.refundPaymentPartial).not.toHaveBeenCalled();
  });

  it('libera a reserva e remove bearer quando a credencial está ausente', async () => {
    const order = makeOrder({ paymentRail: 'mercadopago', gatewayPaymentId: 'MP1' });
    const { service, settings, repo, mp } = build(order);
    (settings.getMercadoPagoAccessToken as jest.Mock).mockResolvedValue('');

    await expect(service.refund(OID, { amount: 3000, reason: 'x' }, ACTOR))
      .rejects.toThrow(/Token do Mercado Pago não configurado/);
    expect(repo.releaseRefundAmount).toHaveBeenCalledWith(OID, 3000);
    expect(mp.refundPaymentPartial).not.toHaveBeenCalled();
  });

  it('redige credencial do erro do gateway e limita a mensagem', async () => {
    const order = makeOrder({ paymentRail: 'mercadopago', gatewayPaymentId: 'MP1' });
    const { service, mp } = build(order);
    (mp.refundPaymentPartial as jest.Mock).mockRejectedValue(
      new Error(`Bearer secret-token ${'x'.repeat(400)}`),
    );

    await expect(service.refund(OID, { amount: 3000, reason: 'x' }, ACTOR))
      .rejects.toThrow(expect.not.stringContaining('secret-token'));
  });

  it('registra resolução como não reestocada quando a reposição falha', async () => {
    const { service, stock, repo } = build(makeOrder());
    (stock.restock as jest.Mock).mockRejectedValue(new Error('estoque offline'));

    await service.refund(OID, {
      amount: 3000, reason: 'avaria',
      items: [{ productId: 'p1', quantity: 1 }], restock: true,
    }, ACTOR);
    expect(repo.pushResolution).toHaveBeenCalledWith(
      OID, expect.objectContaining({ restocked: false }),
    );
  });

  it('falha se o pedido desaparecer ao anexar a resolução', async () => {
    const { service, repo, audit } = build(makeOrder());
    (repo.pushResolution as jest.Mock).mockResolvedValue(null);

    await expect(service.refund(OID, { amount: 1000, reason: 'x' }, ACTOR))
      .rejects.toBeInstanceOf(NotFoundException);
    expect(audit.record).not.toHaveBeenCalled();
  });
});

describe('OrderResolutionService.substitute', () => {
  it('baixa o substituto e registra a troca', async () => {
    const { service, stock, repo } = build(makeOrder());
    await service.substitute(
      OID,
      { originalProductId: 'p1', substituteProductId: 'p2', quantity: 1, reason: 'sem estoque' },
      ACTOR,
    );
    expect(stock.adjust).toHaveBeenCalledWith('p2', -1, expect.any(String), 'op@loja.com');
    expect(repo.pushResolution).toHaveBeenCalledWith(
      OID,
      expect.objectContaining({
        type: 'substitution',
        substitute: expect.objectContaining({ productId: 'p2', name: 'Lírios' }),
      }),
    );
  });

  it('recusa substituição de item fora do pedido', async () => {
    const { service } = build(makeOrder());
    await expect(
      service.substitute(
        OID,
        { originalProductId: 'zzz', substituteProductId: 'p2', quantity: 1, reason: 'x' },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('recusa quantidade maior que a vendida', async () => {
    const { service } = build(makeOrder());
    await expect(
      service.substitute(
        OID,
        { originalProductId: 'p1', substituteProductId: 'p2', quantity: 5, reason: 'x' },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it.each([0, -1, 1.5])('recusa quantidade de substituição inválida: %s', async (quantity) => {
    const { service, stock } = build(makeOrder());
    await expect(service.substitute(
      OID,
      { originalProductId: 'p1', substituteProductId: 'p2', quantity, reason: 'x' },
      ACTOR,
    )).rejects.toBeInstanceOf(BadRequestException);
    expect(stock.adjust).not.toHaveBeenCalled();
  });

  it('recusa substituir um produto por ele mesmo', async () => {
    const { service } = build(makeOrder());
    await expect(service.substitute(
      OID,
      { originalProductId: 'p1', substituteProductId: 'p1', quantity: 1, reason: 'x' },
      ACTOR,
    )).rejects.toBeInstanceOf(BadRequestException);
  });

  it('devolve o original ao estoque e audita a substituição', async () => {
    const { service, stock, repo, audit } = build(makeOrder());
    await service.substitute(OID, {
      originalProductId: 'p1', substituteProductId: 'p2', quantity: 1,
      reason: 'preferência', restockOriginal: true,
    }, ACTOR, 'ip');

    expect(stock.restock).toHaveBeenCalledWith(
      'p1', 1, expect.stringContaining('Substituição'), 'op@loja.com',
    );
    expect(repo.pushResolution).toHaveBeenCalledWith(
      OID, expect.objectContaining({ restocked: true }),
    );
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({
      action: 'order.substitution', ip: 'ip',
    }));
  });

  it('persiste substituição como não reestocada se o retorno falha', async () => {
    const { service, stock, repo } = build(makeOrder());
    (stock.restock as jest.Mock).mockRejectedValue(new Error('falha'));
    await service.substitute(OID, {
      originalProductId: 'p1', substituteProductId: 'p2', quantity: 1,
      reason: 'x', restockOriginal: true,
    }, ACTOR);
    expect(repo.pushResolution).toHaveBeenCalledWith(
      OID, expect.objectContaining({ restocked: false }),
    );
  });

  it('recusa identificador inválido ou pedido inexistente', async () => {
    const invalid = build(makeOrder());
    await expect(invalid.service.substitute(
      'inválido',
      { originalProductId: 'p1', substituteProductId: 'p2', quantity: 1, reason: 'x' },
      ACTOR,
    )).rejects.toBeInstanceOf(NotFoundException);
    expect(invalid.repo.findById).not.toHaveBeenCalled();

    const missing = build(makeOrder());
    (missing.repo.findById as jest.Mock).mockResolvedValue(null);
    await expect(missing.service.substitute(
      OID,
      { originalProductId: 'p1', substituteProductId: 'p2', quantity: 1, reason: 'x' },
      ACTOR,
    )).rejects.toBeInstanceOf(NotFoundException);
  });

  it('falha quando o pedido desaparece ao registrar a substituição', async () => {
    const { service, repo, audit } = build(makeOrder());
    (repo.pushResolution as jest.Mock).mockResolvedValue(null);
    await expect(service.substitute(
      OID,
      { originalProductId: 'p1', substituteProductId: 'p2', quantity: 1, reason: 'x' },
      ACTOR,
    )).rejects.toBeInstanceOf(NotFoundException);
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('registra devolução parcial manual no ledger', async () => {
    const { service, ledger } = build(makeOrder());

    await service.refund(OID, { amount: 3000, reason: 'atraso' }, ACTOR);

    expect(ledger.requestRefund).toHaveBeenCalledWith(
      expect.objectContaining({
        orderId: OID,
        amount: 3000,
        scope: 'partial',
        method: 'manual',
        actor: ACTOR,
      }),
    );
    expect(ledger.completeRefund).toHaveBeenCalledWith({ _id: 'refund-1' }, null);
  });

  it('devolução via gateway concluída carrega o refundId do provedor', async () => {
    const { service, ledger } = build(
      makeOrder({ paymentRail: 'mercadopago', gatewayPaymentId: 'MP1' }),
    );

    await service.refund(OID, { amount: 3000, reason: 'defeito' }, ACTOR);

    expect(ledger.requestRefund).toHaveBeenCalledWith(
      expect.objectContaining({ method: 'gateway' }),
    );
    expect(ledger.completeRefund).toHaveBeenCalledWith({ _id: 'refund-1' }, 'R1');
  });

  it('gateway recusado marca a devolução como falha e não conclui', async () => {
    const { service, mp, ledger } = build(
      makeOrder({ paymentRail: 'mercadopago', gatewayPaymentId: 'MP1' }),
    );
    (mp.refundPaymentPartial as jest.Mock).mockRejectedValue(new Error('recusado'));

    await expect(
      service.refund(OID, { amount: 3000, reason: 'x' }, ACTOR),
    ).rejects.toBeInstanceOf(BadGatewayException);

    expect(ledger.failRefund).toHaveBeenCalledWith(
      { _id: 'refund-1' },
      'recusado',
    );
    expect(ledger.completeRefund).not.toHaveBeenCalled();
  });
});
