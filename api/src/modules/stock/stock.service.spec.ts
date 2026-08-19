import { BadRequestException, NotFoundException } from '@nestjs/common';
import type { ClientSession } from 'mongoose';
import type { ProductsRepository } from '../products/products.repository';
import type { StockLotRepository } from './stock-lot.repository';
import type { StockRepository } from './stock.repository';
import type { StockBalanceService } from './stock-balance.service';
import type { StockReservationService } from './stock-reservation.service';
import { StockService } from './stock.service';

const PRODUCT_ID = '507f1f77bcf86cd799439011';
const ORDER_ID = '507f1f77bcf86cd799439099';
const PRODUCT = { id: PRODUCT_ID, name: 'Rosas', stock: 10, cost: 2000 };
const MOVEMENT = { id: 'movement-1', _id: 'movement-1' };

function build() {
  const products = {
    incrementStock: jest.fn().mockResolvedValue({ ...PRODUCT }),
    decrementStock: jest.fn().mockResolvedValue({ ...PRODUCT, stock: 8 }),
    updateCost: jest.fn().mockResolvedValue(undefined),
    findById: jest.fn().mockResolvedValue(PRODUCT),
    findLowStock: jest.fn().mockResolvedValue([]),
    countLowStock: jest.fn().mockResolvedValue(0),
  } as unknown as ProductsRepository;
  const movements = {
    create: jest.fn().mockResolvedValue(MOVEMENT),
    createMany: jest
      .fn()
      .mockImplementation((docs: unknown[]) =>
        Promise.resolve(
          docs.map((_, index) => ({ _id: `movement-${index + 1}` })),
        ),
      ),
    listByProduct: jest.fn().mockResolvedValue([]),
  } as unknown as StockRepository;
  const lots = {
    create: jest.fn().mockResolvedValue({}),
    findConsumableByProduct: jest.fn().mockResolvedValue([]),
    consume: jest.fn().mockResolvedValue({}),
    listByProduct: jest.fn().mockResolvedValue([]),
    listExpiring: jest.fn().mockResolvedValue([]),
  } as unknown as StockLotRepository;
  const balances = {
    resolveTarget: jest.fn().mockResolvedValue({
      inventoryItemId: 'item-1',
      locationId: 'location-1',
    }),
    applyMovement: jest.fn().mockResolvedValue({ onHand: 10 }),
  } as unknown as StockBalanceService;
  const reservations = {
    commitForOrder: jest.fn().mockResolvedValue(false),
    releaseForOrder: jest.fn().mockResolvedValue(undefined),
  } as unknown as StockReservationService;
  const service = new StockService(
    products, movements, lots, balances, reservations,
  );
  return { service, products, movements, lots, balances, reservations };
}

describe('StockService.restock', () => {
  it('atualiza custo, cria lote rastreável e movimento', async () => {
    const { service, products, lots, movements } = build();
    const result = await service.restock(
      PRODUCT_ID, 5, 'Fornecedor A', 'admin@example.com',
      { cost: 2500, expiresAt: '2026-08-20T00:00:00.000Z' },
    );

    expect(products.updateCost).toHaveBeenCalledWith(PRODUCT_ID, 2500);
    expect(result.product.cost).toBe(2500);
    expect(lots.create).toHaveBeenCalledWith(expect.objectContaining({
      quantity: 5, initialQuantity: 5, cost: 2500,
      expiresAt: new Date('2026-08-20T00:00:00.000Z'),
      note: 'Fornecedor A', by: 'admin@example.com',
    }));
    expect(movements.create).toHaveBeenCalledWith(expect.objectContaining({
      type: 'entrada', delta: 5, resultingStock: 10,
    }));
  });

  it('produto inexistente falha antes de lote ou ledger', async () => {
    const { service, products, lots, movements } = build();
    (products.incrementStock as jest.Mock).mockResolvedValue(null);

    await expect(service.restock(PRODUCT_ID, 1, undefined, 'admin'))
      .rejects.toBeInstanceOf(NotFoundException);
    expect(lots.create).not.toHaveBeenCalled();
    expect(movements.create).not.toHaveBeenCalled();
  });
});

describe('StockService.adjust/registerLoss', () => {
  it('ajuste positivo cria lote sem validade com defaults auditáveis', async () => {
    const { service, lots, movements } = build();
    await service.adjust(PRODUCT_ID, 3, undefined, 'admin');

    expect(lots.create).toHaveBeenCalledWith(expect.objectContaining({
      quantity: 3, expiresAt: null, cost: null,
      note: 'Ajuste de inventário', by: 'admin',
    }));
    expect(movements.create).toHaveBeenCalledWith(expect.objectContaining({
      type: 'ajuste', delta: 3,
    }));
  });

  it('ajuste negativo consome lotes em sequência até completar a quantidade', async () => {
    const { service, lots } = build();
    (lots.findConsumableByProduct as jest.Mock).mockResolvedValue([
      { id: 'lot-early', quantity: 1 },
      { id: 'lot-later', quantity: 5 },
      { id: 'lot-unused', quantity: 9 },
    ]);

    await service.adjust(PRODUCT_ID, -3, 'inventário', 'admin');

    expect(lots.consume).toHaveBeenNthCalledWith(1, 'lot-early', 1, undefined);
    expect(lots.consume).toHaveBeenNthCalledWith(2, 'lot-later', 2, undefined);
    expect(lots.consume).toHaveBeenCalledTimes(2);
  });

  it.each([
    [null, NotFoundException],
    [PRODUCT, BadRequestException],
  ])('diferencia produto inexistente de saldo insuficiente', async (existing, error) => {
    const { service, products } = build();
    (products.decrementStock as jest.Mock).mockResolvedValue(null);
    (products.findById as jest.Mock).mockResolvedValue(existing);

    await expect(service.adjust(PRODUCT_ID, -20, undefined, 'admin'))
      .rejects.toBeInstanceOf(error);
  });

  it('perda baixa FEFO e registra delta negativo', async () => {
    const { service, lots, movements } = build();
    (lots.findConsumableByProduct as jest.Mock).mockResolvedValue([
      { id: 'lot-1', quantity: 5 },
    ]);

    await service.registerLoss(PRODUCT_ID, 2, 'avaria', 'admin');

    expect(lots.consume).toHaveBeenCalledWith('lot-1', 2, undefined);
    expect(movements.create).toHaveBeenCalledWith(expect.objectContaining({
      type: 'perda', delta: -2, note: 'avaria',
    }));
  });

  it('falha best-effort nos lotes não perde o movimento da perda', async () => {
    const { service, lots, movements } = build();
    (lots.findConsumableByProduct as jest.Mock).mockRejectedValue(new Error('lots offline'));

    await expect(service.registerLoss(PRODUCT_ID, 1, undefined, 'admin'))
      .resolves.toBeDefined();
    expect(movements.create).toHaveBeenCalled();
  });

  it.each([
    [null, NotFoundException],
    [PRODUCT, BadRequestException],
  ])('perda diferencia produto inexistente de saldo insuficiente', async (existing, error) => {
    const { service, products } = build();
    (products.decrementStock as jest.Mock).mockResolvedValue(null);
    (products.findById as jest.Mock).mockResolvedValue(existing);

    await expect(service.registerLoss(PRODUCT_ID, 20, undefined, 'admin'))
      .rejects.toBeInstanceOf(error);
  });
});

describe('StockService ledger de venda', () => {
  it('lista vazia não grava nada', async () => {
    const { service, movements, lots } = build();
    await service.recordSales(ORDER_ID, []);
    expect(movements.createMany).not.toHaveBeenCalled();
    expect(lots.findConsumableByProduct).not.toHaveBeenCalled();
  });

  it('grava source keys determinísticas e baixa FEFO na mesma sessão', async () => {
    const { service, movements, lots } = build();
    const session = { id: 'session' } as unknown as ClientSession;
    (lots.findConsumableByProduct as jest.Mock).mockResolvedValue([
      { id: 'lot-1', quantity: 10 },
    ]);
    const entries = [
      { productId: PRODUCT_ID, productName: 'Rosas', quantity: 2, resultingStock: 8 },
      { productId: PRODUCT_ID, productName: 'Rosas', quantity: 1, resultingStock: 7 },
    ];

    await service.recordSales(ORDER_ID, entries, session);

    expect(movements.createMany).toHaveBeenCalledWith([
      expect.objectContaining({ delta: -2, sourceKey: `order:${ORDER_ID}:sale:0` }),
      expect.objectContaining({ delta: -1, sourceKey: `order:${ORDER_ID}:sale:1` }),
    ], session);
    expect(lots.consume).toHaveBeenCalledWith('lot-1', 2, session);
    expect(lots.consume).toHaveBeenCalledWith('lot-1', 1, session);
  });

  it('falha nos lotes propaga para abortar a transação do ledger', async () => {
    const { service, lots } = build();
    (lots.findConsumableByProduct as jest.Mock).mockRejectedValue(new Error('mongo error'));

    await expect(service.recordSales(ORDER_ID, [
      { productId: PRODUCT_ID, productName: 'Rosas', quantity: 1, resultingStock: 9 },
    ])).rejects.toThrow('mongo error');
  });

  it('estorno incrementa produtos e grava movimentos no mesmo commit', async () => {
    const { service, products, movements } = build();
    const session = { id: 'session' } as unknown as ClientSession;

    await service.reverseSale(ORDER_ID, [
      { productId: PRODUCT_ID, productName: 'Rosas', quantity: 2 },
    ], session);

    expect(products.incrementStock).toHaveBeenCalledWith(PRODUCT_ID, 2, session);
    expect(movements.createMany).toHaveBeenCalledWith([
      expect.objectContaining({
        type: 'ajuste', delta: 2, note: `Estorno do pedido ${ORDER_ID}`,
      }),
    ], session);
  });

  it('estorno vazio não grava e produto removido falha fechado', async () => {
    const empty = build();
    await empty.service.reverseSale(ORDER_ID, []);
    expect(empty.movements.createMany).not.toHaveBeenCalled();

    const missing = build();
    (missing.products.incrementStock as jest.Mock).mockResolvedValue(null);
    await expect(missing.service.reverseSale(ORDER_ID, [
      { productId: PRODUCT_ID, productName: 'Rosas', quantity: 1 },
    ])).rejects.toBeInstanceOf(NotFoundException);
    expect(missing.movements.createMany).not.toHaveBeenCalled();
  });
});

describe('StockService consultas', () => {
  it('delega histórico, lotes, alertas e contadores', async () => {
    const { service, products, movements, lots } = build();
    await service.listByProduct(PRODUCT_ID);
    await service.listLots(PRODUCT_ID);
    await service.expiringLots(7);
    await service.lowStock();
    await service.countLowStock();

    expect(movements.listByProduct).toHaveBeenCalledWith(PRODUCT_ID);
    expect(lots.listByProduct).toHaveBeenCalledWith(PRODUCT_ID);
    expect(lots.listExpiring).toHaveBeenCalledWith(expect.any(Date));
    expect(products.findLowStock).toHaveBeenCalled();
    expect(products.countLowStock).toHaveBeenCalled();
  });

  it('espelha cada movimento na projection de saldo', async () => {
    const { service, balances } = build();

    await service.restock(PRODUCT_ID, 5, 'Fornecedor', 'admin@example.com');
    await service.registerLoss(PRODUCT_ID, 2, 'Quebra', 'admin@example.com');
    await service.recordSales(ORDER_ID, [
      { productId: PRODUCT_ID, productName: 'Rosas', quantity: 3, resultingStock: 5 },
    ]);
    await service.reverseSale(ORDER_ID, [
      { productId: PRODUCT_ID, productName: 'Rosas', quantity: 3 },
    ]);

    expect(
      (balances.applyMovement as jest.Mock).mock.calls.map(
        ([, input]) => (input as { delta: number }).delta,
      ),
    ).toEqual([5, -2, -3, 3]);
  });

  it('projection indisponível não impede a venda nem o estorno', async () => {
    const { service, balances } = build();
    (balances.applyMovement as jest.Mock).mockResolvedValue(null);

    await expect(
      service.recordSales(ORDER_ID, [
        { productId: PRODUCT_ID, productName: 'Rosas', quantity: 1, resultingStock: 7 },
      ]),
    ).resolves.toBeUndefined();
  });

  it('sem alvo de projection, o movimento nasce sem referência de item', async () => {
    const { service, movements, balances } = build();
    (balances.resolveTarget as jest.Mock).mockResolvedValue(null);

    await service.restock(PRODUCT_ID, 5, 'Fornecedor', 'admin@example.com');

    expect(movements.create).toHaveBeenCalledWith(
      expect.objectContaining({ inventoryItemId: null, locationId: null }),
    );
    expect(balances.applyMovement).toHaveBeenCalledWith(
      null,
      expect.any(Object),
      undefined,
    );
  });

  it('venda com reserva consome o hold em vez de aplicar o delta de novo', async () => {
    const { service, balances, reservations } = build();
    (reservations.commitForOrder as jest.Mock).mockResolvedValue(true);

    await service.recordSales(ORDER_ID, [
      { productId: PRODUCT_ID, productName: 'Rosas', quantity: 2, resultingStock: 6 },
    ]);

    expect(reservations.commitForOrder).toHaveBeenCalledWith(
      ORDER_ID,
      0,
      'movement-1',
      expect.any(Date),
      undefined,
    );
    expect(balances.applyMovement).not.toHaveBeenCalled();
  });

  it('estorno libera a reserva que nunca virou saída', async () => {
    const { service, reservations } = build();

    await service.reverseSale(ORDER_ID, [
      { productId: PRODUCT_ID, productName: 'Rosas', quantity: 3 },
    ]);

    expect(reservations.releaseForOrder).toHaveBeenCalledWith(
      ORDER_ID,
      0,
      undefined,
    );
  });
});
