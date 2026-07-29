import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { OrderResolutionService } from './order-resolution.service';
import type { OrdersRepository } from './orders.repository';
import type { MercadoPagoService } from '../payments/mercadopago.service';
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
  const service = new OrderResolutionService(repo, mp, settings, stock, audit);
  return { service, repo, mp, settings, stock, audit };
}

describe('OrderResolutionService.refund', () => {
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
});
