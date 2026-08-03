import { emptySalesAggregate, fillDailyRevenue, salesSummary, storefrontSummary } from './metrics-model';

describe('metrics model', () => {
  it('derives profit, margin, ticket, item density and period comparison', () => {
    const result = salesSummary(
      { orders: 3, revenue: 9000, grossRevenue: 11000, discounts: 1000, refunds: 1000, cogs: 3600, units: 6 },
      { ...emptySalesAggregate(), revenue: 6000 },
    );
    expect(result).toMatchObject({ profit: 5400, margin: 0.6, averageTicket: 3000, itemsPerOrder: 2, revenueChange: 0.5 });
  });

  it('handles first-revenue and empty periods without division by zero', () => {
    expect(salesSummary({ ...emptySalesAggregate(), revenue: 100 }, emptySalesAggregate()).revenueChange).toBe(1);
    expect(salesSummary(emptySalesAggregate(), emptySalesAggregate())).toMatchObject({ margin: 0, averageTicket: 0, itemsPerOrder: 0, revenueChange: 0 });
  });

  it('preserves negative profit and declining revenue', () => {
    const result = salesSummary(
      { ...emptySalesAggregate(), orders: 1, revenue: 500, cogs: 800 },
      { ...emptySalesAggregate(), revenue: 1000 },
    );
    expect(result).toMatchObject({ profit: -300, margin: -0.6, revenueChange: -0.5 });
  });

  it('rounds storefront rating and preserves honest zero defaults', () => {
    expect(storefrontSummary({ delivered: 12, customers: 8 }, 4, { average: 4.26, count: 3 })).toEqual({
      deliveredOrders: 12, customersServed: 8, activeProducts: 4, rating: { average: 4.3, count: 3 },
    });
    expect(storefrontSummary(undefined, 0, undefined)).toEqual({
      deliveredOrders: 0, customersServed: 0, activeProducts: 0, rating: { average: 0, count: 0 },
    });
  });

  it('fills missing dates while keeping database aggregates', () => {
    expect(fillDailyRevenue(
      [{ date: '2026-08-02', revenue: 1200, orders: 2 }],
      new Date('2026-08-01T00:00:00.000Z'), new Date('2026-08-03T23:59:59.000Z'),
    )).toEqual([
      { date: '2026-08-01', revenue: 0, orders: 0 },
      { date: '2026-08-02', revenue: 1200, orders: 2 },
      { date: '2026-08-03', revenue: 0, orders: 0 },
    ]);
  });

  it('returns an empty series for an inverted interval', () => {
    expect(fillDailyRevenue([], new Date('2026-08-03'), new Date('2026-08-02'))).toEqual([]);
  });
});
