import { Types } from 'mongoose';
import type { OperationalMetricsService } from '../observability/operational-metrics.service';
import type { OutboxRepository } from '../outbox/outbox.repository';
import type { LotAllocationsRepository } from './lot-allocations.repository';
import type { StockLotDocument } from './schemas/stock-lot.schema';
import { StockAllocationService } from './stock-allocation.service';
import type { StockLotRepository } from './stock-lot.repository';

const ITEM_ID = new Types.ObjectId('507f1f77bcf86cd799439021');
const LOCATION_ID = new Types.ObjectId('507f1f77bcf86cd799439031');
const TARGET = { inventoryItemId: ITEM_ID, locationId: LOCATION_ID };
const LOT_A = new Types.ObjectId('507f1f77bcf86cd799439041');
const LOT_B = new Types.ObjectId('507f1f77bcf86cd799439042');

function lot(id: Types.ObjectId, quantity: number, expiresAt: Date | null) {
  return {
    _id: id,
    quantity,
    version: 0,
    expiresAt,
    createdAt: new Date('2026-08-01T00:00:00.000Z'),
    cost: 100,
  } as unknown as StockLotDocument;
}

function build() {
  const lots = {
    findAllocatable: jest
      .fn()
      .mockResolvedValue([
        lot(LOT_A, 2, new Date('2026-09-01')),
        lot(LOT_B, 9, new Date('2026-09-10')),
      ]),
    consumeAtomically: jest.fn().mockResolvedValue({ quantity: 0 }),
    restore: jest.fn().mockResolvedValue({}),
  } as unknown as StockLotRepository;
  const allocations = {
    findByKeyPrefix: jest.fn().mockResolvedValue([]),
    createMany: jest.fn().mockResolvedValue([{ _id: 'allocation-1' }]),
    listByOwner: jest.fn().mockResolvedValue([]),
  } as unknown as LotAllocationsRepository;
  const outbox = {
    enqueue: jest.fn().mockResolvedValue(undefined),
  } as unknown as OutboxRepository;
  const metrics = {
    stockAllocationFailed: jest.fn(),
  } as unknown as OperationalMetricsService;
  const service = new StockAllocationService(lots, allocations, outbox, metrics);
  return { service, lots, allocations, outbox, metrics };
}

const REQUEST = {
  target: TARGET,
  quantity: 5,
  purpose: 'sale' as const,
  ownerId: 'order-1',
  movementId: '507f1f77bcf86cd799439051',
  idempotencyKey: 'order:order-1:sale:0',
};

describe('StockAllocationService.allocate', () => {
  it('consome os lotes na ordem FEFO e registra a alocação', async () => {
    const { service, lots, allocations, outbox } = build();
    const session = { id: 'session-1' } as never;

    await expect(service.allocate(REQUEST, session)).resolves.toMatchObject({
      kind: 'allocated',
    });

    expect(lots.consumeAtomically).toHaveBeenNthCalledWith(
      1, LOT_A, 2, 0, session,
    );
    expect(lots.consumeAtomically).toHaveBeenNthCalledWith(
      2, LOT_B, 3, 0, session,
    );
    const [records] = (allocations.createMany as jest.Mock).mock.calls[0] as [
      { quantity: number; idempotencyKey: string; unitCost: number | null }[],
    ];
    expect(records).toEqual([
      expect.objectContaining({
        quantity: 2,
        unitCost: 100,
        idempotencyKey: 'order:order-1:sale:0:0',
      }),
      expect.objectContaining({
        quantity: 3,
        idempotencyKey: 'order:order-1:sale:0:1',
      }),
    ]);
    expect(outbox.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'inventory.lot.consumed' }),
      session,
    );
  });

  it('replay do mesmo comando não consome lote de novo', async () => {
    const { service, allocations, lots } = build();
    (allocations.findByKeyPrefix as jest.Mock).mockResolvedValue([
      { _id: 'allocation-1' },
    ]);

    await expect(service.allocate(REQUEST)).resolves.toMatchObject({
      kind: 'replayed',
    });
    expect(lots.consumeAtomically).not.toHaveBeenCalled();
  });

  it('lotes insuficientes não consomem nada e publicam a falha', async () => {
    const { service, lots, allocations, outbox, metrics } = build();
    (lots.findAllocatable as jest.Mock).mockResolvedValue([
      lot(LOT_A, 2, new Date('2026-09-01')),
    ]);

    await expect(service.allocate(REQUEST)).resolves.toEqual({
      kind: 'insufficient',
      shortfall: 3,
    });
    expect(lots.consumeAtomically).not.toHaveBeenCalled();
    expect(allocations.createMany).not.toHaveBeenCalled();
    expect(metrics.stockAllocationFailed).toHaveBeenCalled();
    expect(outbox.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'inventory.allocation.failed',
        payload: expect.objectContaining({ requested: 5, shortfall: 3 }),
      }),
      undefined,
    );
  });

  it('CAS perdido devolve o que já saiu e replaneja', async () => {
    const { service, lots, allocations } = build();
    (lots.consumeAtomically as jest.Mock)
      .mockResolvedValueOnce({ quantity: 0 })
      .mockResolvedValueOnce(null)
      .mockResolvedValue({ quantity: 0 });

    await expect(service.allocate(REQUEST)).resolves.toMatchObject({
      kind: 'allocated',
    });
    // Nada de alocação parcial: o lote consumido na tentativa perdida volta.
    expect(lots.restore).toHaveBeenCalledWith(LOT_A, 2, undefined);
    expect(allocations.createMany).toHaveBeenCalledTimes(1);
  });

  it('disputa persistente termina como insuficiente, nunca como parcial', async () => {
    const { service, lots, allocations, metrics } = build();
    (lots.consumeAtomically as jest.Mock).mockResolvedValue(null);

    await expect(service.allocate(REQUEST)).resolves.toEqual({
      kind: 'insufficient',
      shortfall: 5,
    });
    expect(allocations.createMany).not.toHaveBeenCalled();
    expect(lots.restore).not.toHaveBeenCalled();
    expect(metrics.stockAllocationFailed).toHaveBeenCalled();
  });
});
