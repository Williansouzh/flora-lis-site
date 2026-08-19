import { NotFoundException } from '@nestjs/common';
import { Types } from 'mongoose';
import type { AuthenticatedUser } from 'src/common/roles';
import type { CronLockService } from 'src/common/scheduling/cron-lock.service';
import type { InventoryItemsRepository } from '../inventory/inventory-items.repository';
import type { InventoryItemDocument } from '../inventory/schemas/inventory-item.schema';
import type { OperationalMetricsService } from '../observability/operational-metrics.service';
import type { OutboxRepository } from '../outbox/outbox.repository';
import type { ProductsRepository } from '../products/products.repository';
import type { TenantsService } from '../tenants/tenants.service';
import type { StockBalancesRepository } from './stock-balances.repository';
import type { StockLocationsRepository } from './stock-locations.repository';
import type { StockLotRepository } from './stock-lot.repository';
import { StockReconciliationService } from './stock-reconciliation.service';
import type { StockReconciliationRepository } from './stock-reconciliation.repository';
import type { StockRepository } from './stock.repository';

const ITEM_ID = new Types.ObjectId('507f1f77bcf86cd799439021');
const LOCATION_ID = new Types.ObjectId('507f1f77bcf86cd799439031');
const PRODUCT_ID = new Types.ObjectId('507f1f77bcf86cd799439011');
const RUN_ID = '507f1f77bcf86cd799439041';

const ITEM = {
  _id: ITEM_ID,
  name: 'Rosas',
  sourceKey: `legacy-product:${String(PRODUCT_ID)}`,
} as unknown as InventoryItemDocument;

const ACTOR: AuthenticatedUser = {
  sub: 'user-1',
  email: 'gerente@example.com',
  name: 'Gerente',
  role: 'gerente',
  tenantId: 'tenant-1',
};

const TENANT = {
  id: '507f1f77bcf86cd799439011',
  tenantId: '507f1f77bcf86cd799439011',
  slug: 'a',
  name: 'Loja A',
  plan: 'pro',
};

function build() {
  const run = {
    id: RUN_ID,
    trigger: 'user',
    cursor: null,
    itemsChecked: 0,
    discrepanciesFound: 0,
  };
  const runs = {
    findOpenRun: jest.fn().mockResolvedValue(null),
    createRun: jest.fn().mockResolvedValue(run),
    findRun: jest.fn().mockResolvedValue(run),
    listRuns: jest.fn().mockResolvedValue([run]),
    listDiscrepancies: jest.fn().mockResolvedValue([]),
    claimRun: jest.fn().mockResolvedValue(run),
    saveProgress: jest.fn().mockResolvedValue(run),
    finishRun: jest.fn().mockResolvedValue(run),
    failRun: jest.fn().mockResolvedValue(run),
    recordDiscrepancies: jest.fn().mockResolvedValue(undefined),
  } as unknown as StockReconciliationRepository;
  const items = {
    findPageAfter: jest.fn().mockResolvedValue([ITEM]),
  } as unknown as InventoryItemsRepository;
  const balances = {
    findOne: jest.fn().mockResolvedValue({ onHand: 10 }),
  } as unknown as StockBalancesRepository;
  const locations = {
    ensureDefault: jest.fn().mockResolvedValue({ _id: LOCATION_ID }),
  } as unknown as StockLocationsRepository;
  const movements = {
    sumDeltas: jest.fn().mockResolvedValue(10),
  } as unknown as StockRepository;
  const lots = {
    totalsByProduct: jest.fn().mockResolvedValue({ available: 10, received: 10 }),
  } as unknown as StockLotRepository;
  const products = {
    findById: jest.fn().mockResolvedValue({ stock: 10 }),
  } as unknown as ProductsRepository;
  const outbox = {
    enqueue: jest.fn().mockResolvedValue(undefined),
  } as unknown as OutboxRepository;
  const tenants = {
    listActive: jest.fn().mockResolvedValue([TENANT]),
  } as unknown as TenantsService;
  const cronLock = {
    run: jest
      .fn()
      .mockImplementation((_name: string, _ttl: number, task: () => Promise<void>) =>
        task().then(() => true),
      ),
  } as unknown as CronLockService;
  const metrics = {
    stockReconciliationDiscrepancyFound: jest.fn(),
  } as unknown as OperationalMetricsService;
  const service = new StockReconciliationService(
    runs,
    items,
    balances,
    locations,
    movements,
    lots,
    products,
    outbox,
    tenants,
    cronLock,
    metrics,
  );
  return {
    service, runs, items, balances, locations, movements, lots, products,
    outbox, tenants, cronLock, metrics, run,
  };
}

describe('StockReconciliationService — pedido e leitura', () => {
  it('reaproveita conferência em aberto em vez de enfileirar outra', async () => {
    const { service, runs, run } = build();
    (runs.findOpenRun as jest.Mock).mockResolvedValue(run);

    await expect(service.request(ACTOR)).resolves.toBe(run);
    expect(runs.createRun).not.toHaveBeenCalled();
  });

  it('registra quem pediu a conferência', async () => {
    const { service, runs } = build();

    await service.request(ACTOR);

    expect(runs.createRun).toHaveBeenCalledWith('user', 'user-1');
  });

  it('recusa relatório de conferência inexistente', async () => {
    const { service, runs } = build();
    (runs.findRun as jest.Mock).mockResolvedValue(null);

    await expect(service.report(RUN_ID)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});

describe('StockReconciliationService — comparação', () => {
  it('estoque coerente não gera diferença nem evento de divergência', async () => {
    const { service, runs, outbox } = build();

    await service.processNext();

    expect(runs.recordDiscrepancies).not.toHaveBeenCalled();
    expect(outbox.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'inventory.reconciliation.completed' }),
    );
  });

  it('acusa projection fora do ledger, do saldo legado e dos lotes', async () => {
    const { service, runs, movements, products, lots, metrics } = build();
    (movements.sumDeltas as jest.Mock).mockResolvedValue(8);
    (products.findById as jest.Mock).mockResolvedValue({ stock: 9 });
    (lots.totalsByProduct as jest.Mock).mockResolvedValue({
      available: 7,
      received: 10,
    });

    await service.processNext();

    const [recorded] = (runs.recordDiscrepancies as jest.Mock).mock.calls[0] as [
      { kind: string; expected: number; actual: number; delta: number }[],
    ];
    expect(recorded).toEqual([
      expect.objectContaining({ kind: 'ledger', expected: 8, actual: 10, delta: 2 }),
      expect.objectContaining({ kind: 'legacy_stock', expected: 9, delta: 1 }),
      expect.objectContaining({ kind: 'lots', expected: 7, delta: 3 }),
    ]);
    expect(metrics.stockReconciliationDiscrepancyFound).toHaveBeenCalledWith(3);
  });

  it('produto que nunca teve lote não vira divergência de lote', async () => {
    const { service, runs, lots } = build();
    (lots.totalsByProduct as jest.Mock).mockResolvedValue({
      available: 0,
      received: 0,
    });

    await service.processNext();

    expect(runs.recordDiscrepancies).not.toHaveBeenCalled();
  });

  it('item sem produto legado só é comparado com o ledger', async () => {
    const { service, items, movements, products, lots, runs } = build();
    (items.findPageAfter as jest.Mock).mockResolvedValue([
      { _id: ITEM_ID, name: 'Material', sourceKey: null },
    ]);
    (movements.sumDeltas as jest.Mock).mockResolvedValue(4);

    await service.processNext();

    const [recorded] = (runs.recordDiscrepancies as jest.Mock).mock.calls[0] as [
      { kind: string }[],
    ];
    expect(recorded).toEqual([expect.objectContaining({ kind: 'ledger' })]);
    expect(products.findById).not.toHaveBeenCalled();
    expect(lots.totalsByProduct).not.toHaveBeenCalled();
  });

  it('publica uma detecção por item, com todas as diferenças juntas', async () => {
    const { service, outbox, movements } = build();
    (movements.sumDeltas as jest.Mock).mockResolvedValue(8);

    await service.processNext();

    const event = (outbox.enqueue as jest.Mock).mock.calls
      .map(([value]) => value as { type: string; deduplicationKey: string })
      .find((value) => value.type === 'inventory.discrepancy.detected');
    expect(event?.deduplicationKey).toBe(
      `inventory.discrepancy.detected:${RUN_ID}:${String(ITEM_ID)}`,
    );
  });
});

describe('StockReconciliationService — varredura', () => {
  it('continua de onde parou quando a página está cheia', async () => {
    const { service, items, runs } = build();
    (items.findPageAfter as jest.Mock).mockResolvedValue([ITEM]);

    await service.processNext(1);

    expect(runs.saveProgress).toHaveBeenCalledWith(RUN_ID, String(ITEM_ID), 1, 0);
    expect(runs.finishRun).not.toHaveBeenCalled();
  });

  it('sem item nenhum a conferência termina imediatamente', async () => {
    const { service, items, runs } = build();
    (items.findPageAfter as jest.Mock).mockResolvedValue([]);

    await service.processNext();

    expect(runs.finishRun).toHaveBeenCalledWith(RUN_ID, 0, 0);
  });

  it('sem run devida, nada acontece', async () => {
    const { service, runs, items } = build();
    (runs.claimRun as jest.Mock).mockResolvedValue(null);

    await service.processNext();

    expect(items.findPageAfter).not.toHaveBeenCalled();
  });

  it('falha no meio da varredura marca a run e não derruba o cron', async () => {
    const { service, items, runs } = build();
    (items.findPageAfter as jest.Mock).mockRejectedValue(new Error('mongo fora'));

    await expect(service.processNext()).resolves.toBeUndefined();
    expect(runs.failRun).toHaveBeenCalledWith(RUN_ID, 'mongo fora');
  });

  it('varre loja por loja e não sobrepõe execuções', async () => {
    const { service, tenants, runs } = build();
    let release: () => void = () => undefined;
    (runs.claimRun as jest.Mock).mockImplementation(
      () => new Promise((resolve) => {
        release = () => resolve(null);
      }),
    );

    const first = service.drainPendingRuns();
    await Promise.resolve();
    await service.drainPendingRuns();
    release();
    await first;

    expect(tenants.listActive).toHaveBeenCalledTimes(1);
  });

  it('agenda a conferência diária sob lock e sem duplicar loja', async () => {
    const { service, cronLock, runs } = build();

    await service.scheduleDailyRuns();

    expect(cronLock.run).toHaveBeenCalledWith(
      'stock-reconciliation-daily',
      expect.any(Number),
      expect.any(Function),
    );
    expect(runs.createRun).toHaveBeenCalledWith('schedule', '');
  });

  it('loja com conferência em aberto não recebe outra agendada', async () => {
    const { service, runs, run } = build();
    (runs.findOpenRun as jest.Mock).mockResolvedValue(run);

    await service.scheduleDailyRuns();

    expect(runs.createRun).not.toHaveBeenCalled();
  });
});
