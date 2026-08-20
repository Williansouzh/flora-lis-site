import type { Model } from 'mongoose';
import { AnalyticsProjectionService } from './analytics-projection.service';
import type { AnalyticsRepository } from './analytics.repository';
import type { TenantsService } from '../tenants/tenants.service';
import type { CronLockService } from 'src/common/scheduling/cron-lock.service';

function aggregateModel(rows: unknown[] = []) {
  return {
    aggregate: jest.fn().mockResolvedValue(rows),
    find: jest.fn().mockReturnValue({
      select: jest.fn().mockReturnThis(),
      lean: jest.fn().mockReturnThis(),
      exec: jest.fn().mockResolvedValue(rows),
    }),
    countDocuments: jest.fn().mockReturnValue({
      exec: jest.fn().mockResolvedValue(rows.length),
    }),
  } as unknown as Model<never>;
}

function build(sources: Record<string, unknown[]> = {}) {
  const repo = {
    claimEvent: jest.fn().mockResolvedValue(true),
    increment: jest.fn().mockResolvedValue(undefined),
    replaceDay: jest.fn().mockResolvedValue(undefined),
    series: jest.fn().mockResolvedValue([]),
  } as unknown as AnalyticsRepository;
  const tenants = {
    listActive: jest.fn().mockResolvedValue([]),
  } as unknown as TenantsService;
  const cronLock = {
    run: jest.fn().mockImplementation((_name, _ttl, task: () => unknown) => task()),
  } as unknown as CronLockService;
  const service = new AnalyticsProjectionService(
    repo,
    tenants,
    cronLock,
    aggregateModel(sources.orders),
    aggregateModel(sources.wastes),
    aggregateModel(sources.consumptions),
    aggregateModel(sources.promises),
    aggregateModel(sources.fulfillments),
    aggregateModel(sources.jobs),
    aggregateModel(sources.transitions),
  );
  return { service, repo };
}

const OCCURRED = new Date('2026-05-10T15:00:00.000Z');

describe('AnalyticsProjectionService', () => {
  it('perda soma na projeção de perdas e no custo da margem', async () => {
    const { service, repo } = build();

    await service.consume({
      type: 'waste.recorded',
      deduplicationKey: 'waste.recorded:job-1:item:3',
      payload: { reason: 'quebra', quantity: 3, totalCost: 1200 },
      occurredAt: OCCURRED,
    });

    expect(repo.increment).toHaveBeenCalledWith(
      '2026-05-10',
      'waste',
      'quebra',
      { records: 1, quantity: 3, costCents: 1200 },
    );
    expect(repo.increment).toHaveBeenCalledWith('2026-05-10', 'margin', '', {
      wasteCostCents: 1200,
    });
  });

  it('o mesmo evento não é contado duas vezes', async () => {
    const { service, repo } = build();
    (repo.claimEvent as jest.Mock).mockResolvedValue(false);

    await service.consume({
      type: 'waste.recorded',
      deduplicationKey: 'waste.recorded:job-1:item:3',
      payload: { reason: 'quebra', quantity: 3, totalCost: 1200 },
      occurredAt: OCCURRED,
    });

    expect(repo.increment).not.toHaveBeenCalled();
  });

  it('venda entra na margem com valor e sem PII', async () => {
    const { service, repo } = build();

    await service.consume({
      type: 'order.placed',
      deduplicationKey: 'order.placed:order-1:v1',
      payload: { orderId: 'order-1', total: 25000, origin: 'storefront' },
      occurredAt: OCCURRED,
    });

    expect(repo.increment).toHaveBeenCalledWith('2026-05-10', 'margin', '', {
      orders: 1,
      revenueCents: 25000,
    });
  });

  it('entrega no dia prometido conta como pontual', async () => {
    const { service, repo } = build();

    await service.consume({
      type: 'fulfillment.delivered',
      deduplicationKey: 'fulfillment.delivered:f-1:3',
      payload: {
        method: 'entrega',
        scheduledFor: '2026-05-10T12:00:00.000Z',
        deliveredAt: '2026-05-10T20:00:00.000Z',
      },
      occurredAt: OCCURRED,
    });

    expect(repo.increment).toHaveBeenCalledWith('2026-05-10', 'promise', 'entrega', {
      onTime: 1,
    });
  });

  it('entrega depois do dia prometido conta como atraso', async () => {
    const { service, repo } = build();

    await service.consume({
      type: 'fulfillment.delivered',
      deduplicationKey: 'fulfillment.delivered:f-2:3',
      payload: {
        method: 'entrega',
        scheduledFor: '2026-05-09T12:00:00.000Z',
        deliveredAt: '2026-05-10T20:00:00.000Z',
      },
      occurredAt: OCCURRED,
    });

    expect(repo.increment).toHaveBeenCalledWith('2026-05-10', 'promise', 'entrega', {
      late: 1,
    });
  });

  it('entrega sem promessa não vira pontualidade inventada', async () => {
    const { service, repo } = build();

    await service.consume({
      type: 'fulfillment.delivered',
      deduplicationKey: 'fulfillment.delivered:f-3:3',
      payload: { method: 'retirada', deliveredAt: '2026-05-10T20:00:00.000Z' },
      occurredAt: OCCURRED,
    });

    const promiseCalls = (repo.increment as jest.Mock).mock.calls.filter(
      (call) => call[1] === 'promise',
    );
    expect(promiseCalls).toEqual([]);
  });

  it('montagem em andamento vira o contador "started"', async () => {
    const { service, repo } = build();

    await service.consume({
      type: 'assembly.started',
      deduplicationKey: 'assembly.started:job-1:2',
      payload: { jobId: 'job-1' },
      occurredAt: OCCURRED,
    });

    expect(repo.increment).toHaveBeenCalledWith('2026-05-10', 'assembly', '', {
      started: 1,
    });
  });

  it('evento que não alimenta projeção nem reserva cursor', async () => {
    const { service, repo } = build();

    await service.consume({
      type: 'catalog.variant.created',
      deduplicationKey: 'catalog.variant.created:v-1',
      payload: {},
      occurredAt: OCCURRED,
    });

    expect(repo.claimEvent).not.toHaveBeenCalled();
    expect(repo.increment).not.toHaveBeenCalled();
  });

  it('reconstrução refaz o dia inteiro de cada métrica', async () => {
    const { service, repo } = build();

    const result = await service.rebuild(2);

    expect(result).toEqual({ days: 2, metrics: 5 });
    const metrics = (repo.replaceDay as jest.Mock).mock.calls.map(
      (call) => call[1],
    );
    expect(new Set(metrics)).toEqual(
      new Set(['promise', 'waste', 'margin', 'assembly', 'delivery']),
    );
    // Dois dias × cinco métricas.
    expect((repo.replaceDay as jest.Mock).mock.calls).toHaveLength(10);
  });

  it('a série soma os contadores do período', async () => {
    const { service, repo } = build();
    (repo.series as jest.Mock).mockResolvedValue([
      { date: '2026-05-09', dimension: '', counters: { orders: 2, revenueCents: 1000 } },
      { date: '2026-05-10', dimension: '', counters: { orders: 3, revenueCents: 2000 } },
    ]);

    const result = await service.series('margin', 7);

    expect(result.totals).toEqual({ orders: 5, revenueCents: 3000 });
    expect(result.series).toHaveLength(2);
  });
});
