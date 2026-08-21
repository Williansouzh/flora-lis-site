import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Types, type ClientSession } from 'mongoose';
import type { ProductsRepository } from '../products/products.repository';
import type { StockLotRepository } from './stock-lot.repository';
import type { StockRepository } from './stock.repository';
import type { StockBalanceService } from './stock-balance.service';
import type { StockReservationService } from './stock-reservation.service';
import type { StockAllocationService } from './stock-allocation.service';
import { StockService } from './stock.service';

const PRODUCT_ID = '507f1f77bcf86cd799439011';
const ORDER_ID = '507f1f77bcf86cd799439099';
const ITEM_ID = new Types.ObjectId('507f1f77bcf86cd799439022');
const LOCATION_ID = new Types.ObjectId('507f1f77bcf86cd799439033');
const RESERVATION_ID = new Types.ObjectId('507f1f77bcf86cd799439044');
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
    listByProduct: jest.fn().mockResolvedValue([]),
    listExpiring: jest.fn().mockResolvedValue([]),
  } as unknown as StockLotRepository;
  const balances = {
    resolveTarget: jest.fn().mockResolvedValue({
      inventoryItemId: 'item-1',
      locationId: 'location-1',
    }),
    applyMovement: jest.fn().mockResolvedValue({ onHand: 10 }),
    ensureOpeningBalance: jest.fn().mockResolvedValue(undefined),
    defaultLocationId: jest.fn().mockResolvedValue(LOCATION_ID),
  } as unknown as StockBalanceService;
  const reservations = {
    commitForOrder: jest.fn().mockResolvedValue(false),
    releaseForOrder: jest.fn().mockResolvedValue(undefined),
    commitReservation: jest.fn().mockResolvedValue(true),
  } as unknown as StockReservationService;
  const allocations = {
    allocate: jest.fn().mockResolvedValue({ kind: 'allocated', allocations: [] }),
  } as unknown as StockAllocationService;
  const service = new StockService(
    products, movements, lots, balances, reservations, allocations,
  );
  return {
    service, products, movements, lots, balances, reservations, allocations,
  };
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

  it('ajuste negativo aloca FEFO de verdade em vez de best-effort', async () => {
    const { service, allocations } = build();

    await service.adjust(PRODUCT_ID, -3, 'inventário', 'admin');

    expect(allocations.allocate).toHaveBeenCalledWith(
      expect.objectContaining({ quantity: 3, purpose: 'adjustment' }),
    );
  });

  it('ajuste sem cobertura de lote é desfeito e recusado', async () => {
    const { service, products, movements, allocations } = build();
    (allocations.allocate as jest.Mock).mockResolvedValue({
      kind: 'insufficient',
      shortfall: 2,
    });

    await expect(
      service.adjust(PRODUCT_ID, -3, 'inventário', 'admin'),
    ).rejects.toBeInstanceOf(ConflictException);
    // Devolve o que tinha debitado e não grava movimento nenhum.
    expect(products.incrementStock).toHaveBeenLastCalledWith(PRODUCT_ID, 3);
    expect(movements.create).not.toHaveBeenCalled();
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

  it('perda aloca o lote e registra delta negativo', async () => {
    const { service, allocations, movements } = build();

    await service.registerLoss(PRODUCT_ID, 2, 'avaria', 'admin');

    expect(allocations.allocate).toHaveBeenCalledWith(
      expect.objectContaining({ quantity: 2, purpose: 'loss' }),
    );
    expect(movements.create).toHaveBeenCalledWith(expect.objectContaining({
      type: 'perda', delta: -2, note: 'avaria',
    }));
  });

  it('perda sem cobertura de lote é desfeita e recusada', async () => {
    const { service, products, movements, allocations } = build();
    (allocations.allocate as jest.Mock).mockResolvedValue({
      kind: 'insufficient',
      shortfall: 1,
    });

    await expect(
      service.registerLoss(PRODUCT_ID, 2, 'avaria', 'admin'),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(products.incrementStock).toHaveBeenLastCalledWith(PRODUCT_ID, 2);
    expect(movements.create).not.toHaveBeenCalled();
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
    const { service, movements, allocations } = build();
    await service.recordSales(ORDER_ID, []);
    expect(movements.createMany).not.toHaveBeenCalled();
    expect(allocations.allocate).not.toHaveBeenCalled();
  });

  it('grava source keys determinísticas e aloca FEFO na mesma sessão', async () => {
    const { service, movements, allocations } = build();
    const session = { id: 'session' } as unknown as ClientSession;
    const entries = [
      { productId: PRODUCT_ID, productName: 'Rosas', quantity: 2, resultingStock: 8 },
      { productId: PRODUCT_ID, productName: 'Rosas', quantity: 1, resultingStock: 7 },
    ];

    await service.recordSales(ORDER_ID, entries, session);

    expect(movements.createMany).toHaveBeenCalledWith([
      expect.objectContaining({ delta: -2, sourceKey: `order:${ORDER_ID}:sale:0` }),
      expect.objectContaining({ delta: -1, sourceKey: `order:${ORDER_ID}:sale:1` }),
    ], session);
    expect(allocations.allocate).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        quantity: 2,
        purpose: 'sale',
        ownerId: ORDER_ID,
        idempotencyKey: `order:${ORDER_ID}:sale:0`,
      }),
      session,
    );
    expect(allocations.allocate).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ idempotencyKey: `order:${ORDER_ID}:sale:1` }),
      session,
    );
  });

  it('falha de infraestrutura na alocação aborta a transação do ledger', async () => {
    const { service, allocations } = build();
    (allocations.allocate as jest.Mock).mockRejectedValue(new Error('mongo error'));

    await expect(service.recordSales(ORDER_ID, [
      { productId: PRODUCT_ID, productName: 'Rosas', quantity: 1, resultingStock: 9 },
    ])).rejects.toThrow('mongo error');
  });

  it('venda sem cobertura de lote não derruba o ledger do pedido', async () => {
    const { service, movements, allocations } = build();
    (allocations.allocate as jest.Mock).mockResolvedValue({
      kind: 'insufficient',
      shortfall: 1,
    });

    await expect(service.recordSales(ORDER_ID, [
      { productId: PRODUCT_ID, productName: 'Rosas', quantity: 1, resultingStock: 9 },
    ])).resolves.toBeUndefined();
    expect(movements.createMany).toHaveBeenCalled();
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

describe('StockService.consumeMaterial', () => {
  const input = {
    inventoryItemId: ITEM_ID,
    quantity: 3,
    purpose: 'production' as const,
    ownerId: 'production-1',
    note: 'Buquê de rosas',
    by: 'admin@example.com',
    idempotencyKey: 'production:1:consume',
  };

  it('aloca FEFO no item, soma o custo dos lotes e baixa o saldo direto', async () => {
    const { service, allocations, movements, balances, reservations } = build();
    (allocations.allocate as jest.Mock).mockResolvedValue({
      kind: 'allocated',
      allocations: [
        { quantity: 2, unitCost: 1500 },
        // Lote sem custo cadastrado entra como zero em vez de quebrar a conta.
        { quantity: 1, unitCost: null },
      ],
    });
    const session = { id: 'session' } as unknown as ClientSession;

    const result = await service.consumeMaterial(input, session);

    expect(allocations.allocate).toHaveBeenCalledWith(
      expect.objectContaining({
        target: { inventoryItemId: ITEM_ID, locationId: LOCATION_ID },
        quantity: 3,
        purpose: 'production',
        ownerId: 'production-1',
        movementId: null,
        idempotencyKey: 'production:1:consume',
      }),
      session,
    );
    expect(movements.create).toHaveBeenCalledWith(
      expect.objectContaining({
        productId: null,
        productName: 'Buquê de rosas',
        type: 'consumo',
        delta: -3,
        resultingStock: 0,
        sourceKey: 'production:1:consume',
        inventoryItemId: ITEM_ID,
        locationId: LOCATION_ID,
      }),
      session,
    );
    expect(balances.applyMovement).toHaveBeenCalledWith(
      { inventoryItemId: ITEM_ID, locationId: LOCATION_ID },
      expect.objectContaining({ delta: -3, movementId: 'movement-1' }),
      session,
    );
    expect(reservations.commitReservation).not.toHaveBeenCalled();
    expect(result).toEqual({ movement: MOVEMENT, quantity: 3, totalCost: 3000 });
  });

  it('quantidade fracionada arredonda para cima: não se consome meia haste', async () => {
    const { service, allocations } = build();

    const result = await service.consumeMaterial({ ...input, quantity: 2.1 });

    expect(allocations.allocate).toHaveBeenCalledWith(
      expect.objectContaining({ quantity: 3 }),
      undefined,
    );
    expect(result.quantity).toBe(3);
  });

  it('perda de produção vira movimento de perda, não de consumo', async () => {
    const { service, movements } = build();

    await service.consumeMaterial({ ...input, purpose: 'loss', note: '' });

    expect(movements.create).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'perda', productName: 'Material' }),
      undefined,
    );
  });

  it('com reserva o hold é consumido em vez de baixar o saldo de novo', async () => {
    const { service, balances, reservations } = build();

    await service.consumeMaterial({ ...input, reservationId: RESERVATION_ID });

    expect(reservations.commitReservation).toHaveBeenCalledWith(
      RESERVATION_ID,
      'movement-1',
      undefined,
    );
    expect(balances.applyMovement).not.toHaveBeenCalled();
  });

  it('sem lote que cubra, recusa antes de gravar movimento ou saldo', async () => {
    const { service, allocations, movements, balances } = build();
    (allocations.allocate as jest.Mock).mockResolvedValue({
      kind: 'insufficient',
      shortfall: 2,
    });

    await expect(service.consumeMaterial(input)).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(movements.create).not.toHaveBeenCalled();
    expect(balances.applyMovement).not.toHaveBeenCalled();
  });
});

describe('StockService sem alvo de estoque resolvido', () => {
  it('saída operada não aloca lote quando o item não foi resolvido', async () => {
    const { service, balances, allocations, movements } = build();
    (balances.resolveTarget as jest.Mock).mockResolvedValue(null);

    await service.registerLoss(PRODUCT_ID, 2, 'avaria', 'admin');

    // Sem alvo não há lote a debitar; a perda continua registrada no ledger.
    expect(balances.ensureOpeningBalance).not.toHaveBeenCalled();
    expect(allocations.allocate).not.toHaveBeenCalled();
    expect(movements.create).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'perda', delta: -2 }),
    );
  });

  it('movimento não gravado não vira projection de saldo', async () => {
    const { service, movements, balances } = build();
    (movements.createMany as jest.Mock).mockResolvedValue([]);

    await service.recordSales(ORDER_ID, [
      { productId: PRODUCT_ID, productName: 'Rosas', quantity: 1, resultingStock: 9 },
    ]);

    expect(balances.applyMovement).not.toHaveBeenCalled();
  });
});
