import type { ConfigService } from '@nestjs/config';
import { Types } from 'mongoose';
import { TenantPlatformQueryService } from './tenant-platform-query.service';

function fluent(result: unknown) {
  const query: Record<string, jest.Mock> = {};
  for (const method of ['select', 'sort', 'skip', 'limit', 'lean']) {
    query[method] = jest.fn().mockReturnValue(query);
  }
  query.exec = jest.fn().mockResolvedValue(result);
  return query;
}

function setup(prices: Record<string, number | undefined> = {}) {
  const model = {
    find: jest.fn(),
    findById: jest.fn(),
    countDocuments: jest.fn(),
    aggregate: jest.fn(),
  };
  const collections = new Map<string, { countDocuments: jest.Mock; aggregate: jest.Mock }>();
  const connection = {
    collection: jest.fn((name: string) => {
      if (!collections.has(name)) {
        collections.set(name, {
          countDocuments: jest.fn(),
          aggregate: jest.fn(),
        });
      }
      return collections.get(name)!;
    }),
  };
  const config = { get: jest.fn((key: string) => prices[key]) };
  return {
    service: new TenantPlatformQueryService(
      model as never,
      connection as never,
      config as unknown as ConfigService,
    ),
    model,
    connection,
    collections,
    config,
  };
}

describe('TenantPlatformQueryService', () => {
  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(new Date('2026-08-03T12:34:56.000Z'));
  });

  afterEach(() => jest.useRealTimers());

  it('paginates projected tenants and converts persistence identifiers', async () => {
    const { service, model } = setup();
    const id = new Types.ObjectId();
    const query = fluent([{ _id: id, name: 'Flora', __v: 2 }]);
    model.find.mockReturnValue(query);
    model.countDocuments.mockResolvedValue(23);

    await expect(service.listAllPaginated(2, 10)).resolves.toEqual({
      items: [{ id: id.toString(), name: 'Flora' }],
      total: 23,
    });
    expect(query.select).toHaveBeenCalledWith(
      'name slug customDomain status plan planActivatedAt onboardingCompleted createdAt',
    );
    expect(query.sort).toHaveBeenCalledWith({ createdAt: -1, _id: -1 });
    expect(query.skip).toHaveBeenCalledWith(10);
    expect(query.limit).toHaveBeenCalledWith(10);
  });

  it('applies safe pagination defaults', async () => {
    const { service, model } = setup();
    const query = fluent([]);
    model.find.mockReturnValue(query);
    model.countDocuments.mockResolvedValue(0);

    await service.listAllPaginated();

    expect(query.skip).toHaveBeenCalledWith(0);
    expect(query.limit).toHaveBeenCalledWith(20);
  });

  it('returns referral code and count using the tenant identifier', async () => {
    const { service, model } = setup();
    const id = new Types.ObjectId().toString();
    const query = fluent({ referralCode: 'FLORA-ABCD' });
    model.findById.mockReturnValue(query);
    model.countDocuments.mockResolvedValue(4);

    await expect(service.referralInfo(id)).resolves.toEqual({
      code: 'FLORA-ABCD', referrals: 4,
    });
    expect(model.countDocuments).toHaveBeenCalledWith({
      referredByTenantId: new Types.ObjectId(id),
    });
  });

  it('uses an empty referral code when the tenant is absent', async () => {
    const { service, model } = setup();
    model.findById.mockReturnValue(fluent(null));
    model.countDocuments.mockResolvedValue(0);

    await expect(service.referralInfo(new Types.ObjectId().toString())).resolves.toEqual({
      code: '', referrals: 0,
    });
  });

  it('counts only active stores already published', async () => {
    const { service, model } = setup();
    model.countDocuments.mockResolvedValue(12);

    await expect(service.publicStats()).resolves.toEqual({ liveStores: 12 });
    expect(model.countDocuments).toHaveBeenCalledWith({
      status: 'active',
      goLiveAt: { $ne: null, $lte: new Date('2026-08-03T12:34:56.000Z') },
    });
  });

  it('avoids database work for an empty tenant page', async () => {
    const { service, connection } = setup();

    await expect(service.countsByTenant([])).resolves.toEqual(new Map());
    expect(connection.collection).not.toHaveBeenCalled();
  });

  it('merges collection aggregates and ignores rows without a tenant', async () => {
    const { service, collections, connection } = setup();
    const first = new Types.ObjectId();
    const second = new Types.ObjectId();
    for (const name of ['products', 'orders', 'adminusers']) connection.collection(name);
    collections.get('products')!.aggregate.mockReturnValue({
      toArray: jest.fn().mockResolvedValue([{ _id: first, total: 3 }, { _id: null, total: 99 }]),
    });
    collections.get('adminusers')!.aggregate.mockReturnValue({
      toArray: jest.fn().mockResolvedValue([{ _id: second, total: 2 }]),
    });
    collections.get('orders')!.aggregate
      .mockReturnValueOnce({ toArray: jest.fn().mockResolvedValue([{ _id: first, total: 7 }]) })
      .mockReturnValueOnce({ toArray: jest.fn().mockResolvedValue([{ _id: first, total: 1 }]) });

    await expect(service.countsByTenant([first.toString(), second.toString()])).resolves.toEqual(
      new Map([
        [first.toString(), { products: 3, orders: 7, admins: 0, ordersThisMonth: 1 }],
        [second.toString(), { products: 0, orders: 0, admins: 2, ordersThisMonth: 0 }],
      ]),
    );
    expect(collections.get('orders')!.aggregate).toHaveBeenLastCalledWith([
      {
        $match: {
          tenantId: { $in: [first, second] },
          createdAt: { $gte: new Date('2026-08-01T00:00:00.000Z') },
        },
      },
      { $group: { _id: '$tenantId', total: { $sum: 1 } } },
    ]);
  });

  it('counts monthly orders for one tenant with a UTC cutoff', async () => {
    const { service, connection, collections } = setup();
    const id = new Types.ObjectId();
    connection.collection('orders');
    collections.get('orders')!.countDocuments.mockResolvedValue(8);

    await expect(service.ordersThisMonthForTenant(id.toString())).resolves.toBe(8);
    expect(collections.get('orders')!.countDocuments).toHaveBeenCalledWith({
      tenantId: id,
      createdAt: { $gte: new Date('2026-08-01T00:00:00.000Z') },
    });
  });

  it('builds the platform summary and estimates MRR with configured prices', async () => {
    const { service, model, connection, collections } = setup({
      essentialPlanPrice: 8000,
      proPlanPrice: 15000,
      completePlanPrice: 25000,
    });
    model.countDocuments
      .mockResolvedValueOnce(20)
      .mockResolvedValueOnce(7)
      .mockResolvedValueOnce(3)
      .mockResolvedValueOnce(2)
      .mockResolvedValueOnce(4);
    connection.collection('orders');
    collections.get('orders')!.countDocuments
      .mockResolvedValueOnce(100)
      .mockResolvedValueOnce(15);
    model.aggregate.mockResolvedValue([
      { _id: 'essential', count: 2 },
      { _id: 'pro', count: 3 },
      { _id: 'complete', count: 1 },
      { _id: 'legacy', count: 9 },
    ]);

    await expect(service.platformSummary()).resolves.toEqual({
      tenants: 20,
      proTenants: 7,
      orders: 100,
      ordersThisMonth: 15,
      trials: 3,
      pastDue: 2,
      newLast30d: 4,
      mrrCents: 86000,
    });
    expect(model.countDocuments).toHaveBeenNthCalledWith(5, {
      createdAt: { $gte: new Date('2026-07-04T12:34:56.000Z') },
    });
  });

  it('uses package price defaults when configuration is absent', async () => {
    const { service, model, connection, collections } = setup();
    model.countDocuments.mockResolvedValue(0);
    connection.collection('orders');
    collections.get('orders')!.countDocuments.mockResolvedValue(0);
    model.aggregate.mockResolvedValue([
      { _id: 'essential', count: 1 }, { _id: 'pro', count: 1 }, { _id: 'complete', count: 1 },
    ]);

    await expect(service.platformSummary()).resolves.toMatchObject({ mrrCents: 47700 });
  });
});
