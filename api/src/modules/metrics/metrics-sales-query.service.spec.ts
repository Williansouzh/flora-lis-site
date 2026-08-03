import type { Model } from 'mongoose';
import type { OrderDocument } from '../orders/schemas/order.schema';
import { emptySalesAggregate } from './metrics-model';
import { MetricsSalesQueryService } from './metrics-sales-query.service';

describe('MetricsSalesQueryService', () => {
  const aggregate = jest.fn();
  const service = new MetricsSalesQueryService({ aggregate } as unknown as Model<OrderDocument>);
  const since = new Date('2026-08-01T00:00:00.000Z');

  beforeEach(() => aggregate.mockReset());

  it('returns financial aggregation and applies an exclusive previous-period bound', async () => {
    const row = { ...emptySalesAggregate(), orders: 2, revenue: 3000 };
    aggregate.mockResolvedValue([row]);
    const before = new Date('2026-08-03T00:00:00.000Z');
    await expect(service.sales(since, before)).resolves.toEqual(row);
    expect(aggregate.mock.calls[0][0][0].$match.createdAt).toEqual({ $gte: since, $lt: before });
    expect(aggregate.mock.calls[0][0][0].$match).toMatchObject({ status: { $ne: 'cancelado' }, paymentStatus: 'approved' });
  });

  it('returns a complete zero aggregate for an empty period', async () => {
    aggregate.mockResolvedValue([]);
    await expect(service.sales(since)).resolves.toEqual(emptySalesAggregate());
    expect(aggregate.mock.calls[0][0][0].$match.createdAt).toEqual({ $gte: since });
  });

  it.each(['origin', 'paymentMethod'] as const)('groups refundable revenue by %s with an explicit unknown bucket', async (field) => {
    aggregate.mockResolvedValue([{ _id: 'pix', orders: 2, revenue: 2000 }, { _id: '', orders: 1, revenue: 500 }]);
    await expect(service.breakdown(since, field)).resolves.toEqual({
      pix: { orders: 2, revenue: 2000 }, 'não informado': { orders: 1, revenue: 500 },
    });
    expect(aggregate.mock.calls[0][0][1].$group._id).toBe(`$${field}`);
  });

  it('limits the product ranking and derives profit in Mongo', async () => {
    aggregate.mockResolvedValue([{ productId: 'p1', name: 'Rosas', units: 2, revenue: 3000, profit: 1200 }]);
    await expect(service.topProducts(since)).resolves.toHaveLength(1);
    const pipeline = aggregate.mock.calls[0][0];
    expect(pipeline).toContainEqual({ $limit: 10 });
    expect(pipeline).toContainEqual(expect.objectContaining({ $project: expect.objectContaining({ profit: { $subtract: ['$revenue', '$cost'] } }) }));
  });

  it('maps status counts and returns daily rows using the business timezone', async () => {
    aggregate.mockResolvedValueOnce([{ _id: 'entregue', n: 4 }, { _id: 'cancelado', n: 1 }]);
    await expect(service.ordersByStatus()).resolves.toEqual({ entregue: 4, cancelado: 1 });
    aggregate.mockResolvedValueOnce([{ date: '2026-08-01', revenue: 1000, orders: 1 }]);
    await expect(service.dailyRevenueRows(since)).resolves.toEqual([{ date: '2026-08-01', revenue: 1000, orders: 1 }]);
    expect(JSON.stringify(aggregate.mock.calls[1][0])).toContain('America/Sao_Paulo');
  });
});
