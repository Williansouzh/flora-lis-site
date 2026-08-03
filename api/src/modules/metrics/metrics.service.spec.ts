import type { Model } from 'mongoose';
import type { OrderDocument } from '../orders/schemas/order.schema';
import type { ProductDocument } from '../products/schemas/product.schema';
import type { ReviewDocument } from '../reviews/schemas/review.schema';
import { emptySalesAggregate } from './metrics-model';
import type { MetricsInventoryQueryService } from './metrics-inventory-query.service';
import type { MetricsSalesQueryService } from './metrics-sales-query.service';
import { MetricsService } from './metrics.service';

describe('MetricsService facade', () => {
  const ordersAggregate = jest.fn(), countDocuments = jest.fn(), reviewsAggregate = jest.fn();
  const sales = jest.fn(), ordersByStatus = jest.fn(), breakdown = jest.fn(), topProducts = jest.fn(), dailyRevenueRows = jest.fn();
  const movementsSince = jest.fn(), inventory = jest.fn(), expiringUntil = jest.fn();
  const service = new MetricsService(
    { aggregate: ordersAggregate } as unknown as Model<OrderDocument>,
    { countDocuments } as unknown as Model<ProductDocument>,
    { aggregate: reviewsAggregate } as unknown as Model<ReviewDocument>,
    { sales, ordersByStatus, breakdown, topProducts, dailyRevenueRows } as unknown as MetricsSalesQueryService,
    { movementsSince, inventory, expiringUntil } as unknown as MetricsInventoryQueryService,
  );

  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(new Date('2026-08-10T12:00:00.000Z'));
    for (const mock of [ordersAggregate, countDocuments, reviewsAggregate, sales, ordersByStatus, breakdown,
      topProducts, dailyRevenueRows, movementsSince, inventory, expiringUntil]) mock.mockReset();
  });
  afterEach(() => jest.useRealTimers());

  it('combines truthful storefront statistics in three parallel queries', async () => {
    ordersAggregate.mockResolvedValue([{ delivered: 8, customers: 5 }]);
    countDocuments.mockResolvedValue(12); reviewsAggregate.mockResolvedValue([{ average: 4.76, count: 9 }]);
    await expect(service.storefrontStats()).resolves.toEqual({
      deliveredOrders: 8, customersServed: 5, activeProducts: 12, rating: { average: 4.8, count: 9 },
    });
    expect(countDocuments).toHaveBeenCalledWith({ isActive: true });
  });

  it('orchestrates current/previous sales and inventory horizons', async () => {
    sales.mockResolvedValue(emptySalesAggregate()); ordersByStatus.mockResolvedValue({ entregue: 2 });
    breakdown.mockResolvedValue({}); topProducts.mockResolvedValue([]);
    movementsSince.mockResolvedValue({ entrada: 0, venda: 0, perda: 0, ajuste: 0 });
    inventory.mockResolvedValue({ products: 0, units: 0, valuationCost: 0, valuationRetail: 0, lowStock: 0, outOfStock: 0 });
    expiringUntil.mockResolvedValue({ lots: 0, units: 0 });
    const result = await service.overview(7);
    expect(result.period).toEqual({ days: 7, since: '2026-08-03T12:00:00.000Z' });
    expect(sales).toHaveBeenNthCalledWith(1, new Date('2026-08-03T12:00:00.000Z'));
    expect(sales).toHaveBeenNthCalledWith(2, new Date('2026-07-27T12:00:00.000Z'), new Date('2026-08-03T12:00:00.000Z'));
    expect(expiringUntil).toHaveBeenCalledWith(new Date('2026-08-17T12:00:00.000Z'));
  });

  it('requests the exact daily window and fills missing days', async () => {
    dailyRevenueRows.mockResolvedValue([{ date: '2026-08-09', revenue: 500, orders: 1 }]);
    await expect(service.dailyRevenue(3)).resolves.toEqual([
      { date: '2026-08-08', revenue: 0, orders: 0 }, { date: '2026-08-09', revenue: 500, orders: 1 },
      { date: '2026-08-10', revenue: 0, orders: 0 },
    ]);
    expect(dailyRevenueRows).toHaveBeenCalledWith(new Date(2026, 7, 8, 0, 0, 0, 0));
  });
});
