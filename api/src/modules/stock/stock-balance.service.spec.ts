import { NotFoundException } from '@nestjs/common';
import { Types } from 'mongoose';
import type { InventoryItemsRepository } from '../inventory/inventory-items.repository';
import type { InventoryItemDocument } from '../inventory/schemas/inventory-item.schema';
import type { OperationalMetricsService } from '../observability/operational-metrics.service';
import type { OutboxRepository } from '../outbox/outbox.repository';
import type { StockBalanceDocument } from './schemas/stock-balance.schema';
import type { StockLocationDocument } from './schemas/stock-location.schema';
import { StockBalanceService } from './stock-balance.service';
import type { StockBalancesRepository } from './stock-balances.repository';
import type { StockLocationsRepository } from './stock-locations.repository';
import type { StockLotRepository } from './stock-lot.repository';
import type { StockRepository } from './stock.repository';

const PRODUCT_ID = '507f1f77bcf86cd799439011';
const ITEM_ID = new Types.ObjectId('507f1f77bcf86cd799439021');
const LOCATION_ID = new Types.ObjectId('507f1f77bcf86cd799439031');

const ITEM = { _id: ITEM_ID, name: 'Rosas' } as unknown as InventoryItemDocument;
const LOCATION = { _id: LOCATION_ID } as unknown as StockLocationDocument;
const BALANCE = {
  _id: 'balance-1',
  onHand: 8,
  reserved: 0,
  available: 8,
  version: 1,
} as unknown as StockBalanceDocument;

function build() {
  const balances = {
    // Saldo já semeado: version > 0 significa ledger com histórico.
    ensure: jest.fn().mockResolvedValue({ ...BALANCE, version: 1 }),
    applyDelta: jest.fn().mockResolvedValue(BALANCE),
    rebuild: jest.fn().mockResolvedValue(BALANCE),
    findOne: jest.fn().mockResolvedValue(BALANCE),
  } as unknown as StockBalancesRepository;
  const locations = {
    ensureDefault: jest.fn().mockResolvedValue(LOCATION),
  } as unknown as StockLocationsRepository;
  const items = {
    findBySourceKey: jest.fn().mockResolvedValue(ITEM),
    findById: jest.fn().mockResolvedValue(ITEM),
    create: jest.fn().mockResolvedValue(ITEM),
  } as unknown as InventoryItemsRepository;
  const movements = {
    sumDeltas: jest.fn().mockResolvedValue(8),
    create: jest.fn().mockResolvedValue({ _id: 'movement-opening' }),
  } as unknown as StockRepository;
  const outbox = {
    enqueue: jest.fn().mockResolvedValue(undefined),
  } as unknown as OutboxRepository;
  const metrics = {
    stockBalanceWriteFailed: jest.fn(),
    stockBalanceDivergenceDetected: jest.fn(),
  } as unknown as OperationalMetricsService;
  const lots = {
    create: jest.fn().mockResolvedValue({ _id: 'lot-1' }),
  } as unknown as StockLotRepository;
  const service = new StockBalanceService(
    balances,
    locations,
    items,
    movements,
    lots,
    outbox,
    metrics,
  );
  return { service, balances, locations, items, movements, lots, outbox, metrics };
}

const DELTA = {
  productId: PRODUCT_ID,
  productName: 'Rosas',
  delta: -2,
  resultingStock: 8,
  movementId: 'movement-1',
};
const TARGET = { inventoryItemId: ITEM_ID, locationId: LOCATION_ID };

describe('StockBalanceService.applyMovement', () => {
  it('projeta o delta e publica o evento na mesma sessão', async () => {
    const { service, balances, outbox } = build();
    const session = { id: 'session-1' } as never;

    await expect(
      service.applyMovement(TARGET, DELTA, session),
    ).resolves.toBe(BALANCE);

    expect(balances.applyDelta).toHaveBeenCalledWith(
      ITEM_ID,
      LOCATION_ID,
      -2,
      1,
      expect.any(Date),
      session,
    );
    expect(outbox.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'inventory.balance.changed',
        deduplicationKey: 'inventory.balance.changed:movement-1',
        payload: expect.objectContaining({
          productId: PRODUCT_ID,
          movementId: 'movement-1',
          delta: -2,
          onHand: 8,
          available: 8,
          version: 1,
        }),
      }),
      session,
    );
  });

  it('sem alvo resolvido, nada é projetado', async () => {
    const { service, balances, outbox } = build();

    await expect(service.applyMovement(null, DELTA)).resolves.toBeNull();
    expect(balances.applyDelta).not.toHaveBeenCalled();
    expect(outbox.enqueue).not.toHaveBeenCalled();
  });

  it('materializa o item de inventário do produto novo', async () => {
    const { service, items } = build();
    (items.findBySourceKey as jest.Mock).mockResolvedValueOnce(null);

    await service.resolveTarget(PRODUCT_ID, 'Rosas');

    expect(items.create).toHaveBeenCalledWith(
      expect.objectContaining({
        sourceKey: `legacy-product:${PRODUCT_ID}`,
        type: 'finished_good',
        unit: 'unit',
      }),
      undefined,
    );
  });

  it('aceita o item vencedor quando duas movimentações o criam juntas', async () => {
    const { service, items } = build();
    (items.findBySourceKey as jest.Mock)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(ITEM);
    (items.create as jest.Mock).mockRejectedValue({ code: 11000 });

    await expect(service.resolveTarget(PRODUCT_ID, 'Rosas')).resolves.toEqual(
      TARGET,
    );
  });

  it('saldo insuficiente vira divergência e não derruba a venda', async () => {
    const { service, balances, metrics, outbox } = build();
    (balances.ensure as jest.Mock).mockResolvedValue({
      ...BALANCE,
      onHand: 1,
      version: 1,
    });
    (balances.applyDelta as jest.Mock).mockResolvedValue(null);

    await expect(service.applyMovement(TARGET, DELTA)).resolves.toBeNull();
    expect(metrics.stockBalanceDivergenceDetected).toHaveBeenCalled();
    expect(outbox.enqueue).not.toHaveBeenCalled();
  });

  it('repete o CAS quando outra escrita venceu a corrida', async () => {
    const { service, balances } = build();
    (balances.applyDelta as jest.Mock)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(BALANCE);

    await expect(service.applyMovement(TARGET, DELTA)).resolves.toBe(BALANCE);
    expect(balances.applyDelta).toHaveBeenCalledTimes(2);
  });

  it('falha ao resolver o alvo é contada e engolida', async () => {
    const { service, locations, metrics } = build();
    (locations.ensureDefault as jest.Mock).mockRejectedValue(
      new Error('mongo fora'),
    );

    await expect(service.resolveTarget(PRODUCT_ID, 'Rosas')).resolves.toBeNull();
    expect(metrics.stockBalanceWriteFailed).toHaveBeenCalled();
  });

  it('falha ao aplicar o delta é contada e engolida', async () => {
    const { service, balances, metrics } = build();
    (balances.ensure as jest.Mock).mockRejectedValue(new Error('mongo fora'));

    await expect(service.applyMovement(TARGET, DELTA)).resolves.toBeNull();
    expect(metrics.stockBalanceWriteFailed).toHaveBeenCalled();
  });
});

describe('StockBalanceService — diagnóstico e rebuild', () => {
  it('compara projection e ledger', async () => {
    const { service, movements } = build();
    (movements.sumDeltas as jest.Mock).mockResolvedValue(6);

    await expect(service.diagnose(String(ITEM_ID))).resolves.toEqual({
      stockBalance: expect.objectContaining({ onHand: 8 }),
      ledgerOnHand: 6,
      divergence: 2,
    });
  });

  it('recusa diagnosticar item inexistente', async () => {
    const { service, items } = build();
    (items.findById as jest.Mock).mockResolvedValue(null);

    await expect(service.diagnose('inexistente')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('reconstrói o saldo a partir da soma dos movimentos', async () => {
    const { service, balances } = build();

    await expect(
      service.rebuildFromLedger(ITEM_ID, LOCATION_ID),
    ).resolves.toBe(BALANCE);
    expect(balances.rebuild).toHaveBeenCalledWith(
      ITEM_ID,
      LOCATION_ID,
      8,
      undefined,
    );
  });

  it('recusa rebuild quando o próprio ledger soma negativo', async () => {
    const { service, balances, metrics, movements } = build();
    (movements.sumDeltas as jest.Mock).mockResolvedValue(-3);

    await expect(
      service.rebuildFromLedger(ITEM_ID, LOCATION_ID),
    ).resolves.toBeNull();
    expect(balances.rebuild).not.toHaveBeenCalled();
    expect(metrics.stockBalanceDivergenceDetected).toHaveBeenCalled();
  });

  it('semeia o saldo de abertura como movimento na primeira movimentação', async () => {
    const { service, movements, balances } = build();
    (balances.ensure as jest.Mock).mockResolvedValue({
      ...BALANCE,
      onHand: 0,
      version: 0,
    });

    await service.applyMovement(TARGET, DELTA);

    // Estoque antes do movimento: resultingStock (8) menos o delta (-2).
    expect(movements.create).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'opening_balance',
        delta: 10,
        sourceKey: `opening-balance:${String(ITEM_ID)}:${String(LOCATION_ID)}`,
      }),
      undefined,
    );
    expect(balances.applyDelta).toHaveBeenNthCalledWith(
      1,
      ITEM_ID,
      LOCATION_ID,
      10,
      0,
      expect.any(Date),
      undefined,
    );
  });

  it('a abertura também cria o lote que o FEFO vai consumir', async () => {
    const { service, balances, lots } = build();
    (balances.ensure as jest.Mock).mockResolvedValue({
      ...BALANCE,
      onHand: 0,
      version: 0,
    });

    await service.applyMovement(TARGET, DELTA);

    expect(lots.create).toHaveBeenCalledWith(
      expect.objectContaining({
        quantity: 10,
        initialQuantity: 10,
        expiresAt: null,
        isLegacyOpening: true,
      }),
      undefined,
    );
  });

  it('não semeia quando o estoque anterior era zero', async () => {
    const { service, movements, balances } = build();
    (balances.ensure as jest.Mock).mockResolvedValue({
      ...BALANCE,
      onHand: 0,
      version: 0,
    });

    await service.applyMovement(TARGET, {
      ...DELTA,
      delta: 5,
      resultingStock: 5,
    });

    expect(movements.create).not.toHaveBeenCalled();
  });

  it('semeadura concorrente perdida não interrompe a projeção', async () => {
    const { service, movements, balances } = build();
    (balances.ensure as jest.Mock).mockResolvedValue({
      ...BALANCE,
      onHand: 0,
      version: 0,
    });
    (movements.create as jest.Mock).mockRejectedValue({ code: 11000 });

    await expect(service.applyMovement(TARGET, DELTA)).resolves.toBe(BALANCE);
  });
});
