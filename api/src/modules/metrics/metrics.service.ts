import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Order, OrderDocument } from '../orders/schemas/order.schema';
import { Product, ProductDocument } from '../products/schemas/product.schema';
import { Review, ReviewDocument } from '../reviews/schemas/review.schema';
import { fillDailyRevenue, salesSummary, storefrontSummary, type StockMetrics, type StorefrontStats } from './metrics-model';
import { MetricsInventoryQueryService } from './metrics-inventory-query.service';
import { MetricsSalesQueryService } from './metrics-sales-query.service';
export type { StockMetrics, StorefrontStats } from './metrics-model';

@Injectable()
export class MetricsService {
  constructor(
    @InjectModel(Order.name) private readonly orders: Model<OrderDocument>,
    @InjectModel(Product.name) private readonly products: Model<ProductDocument>,
    @InjectModel(Review.name) private readonly reviews: Model<ReviewDocument>,
    private readonly salesQueries: MetricsSalesQueryService,
    private readonly inventoryQueries: MetricsInventoryQueryService,
  ) {}

  async storefrontStats(): Promise<StorefrontStats> {
    const [orders, activeProducts, rating] = await Promise.all([
      this.orders.aggregate<{ delivered: number; customers: number }>([
        { $match: { status: 'entregue' } },
        { $group: { _id: '$customerPhone', pedidos: { $sum: 1 } } },
        { $group: { _id: null, delivered: { $sum: '$pedidos' }, customers: { $sum: 1 } } },
      ]),
      this.products.countDocuments({ isActive: true }),
      this.reviews.aggregate<{ average: number; count: number }>([
        { $match: { isApproved: true } },
        { $group: { _id: null, average: { $avg: '$rating' }, count: { $sum: 1 } } },
      ]),
    ]);
    return storefrontSummary(orders[0], activeProducts, rating[0]);
  }

  async overview(days: number): Promise<StockMetrics> {
    const since = new Date(); since.setDate(since.getDate() - days);
    const expiryHorizon = new Date(); expiryHorizon.setDate(expiryHorizon.getDate() + 7);
    const previousSince = new Date(since); previousSince.setDate(previousSince.getDate() - days);
    const [sales, previous, byStatus, movements, inventory, expiring, origins, payments, topProducts] = await Promise.all([
      this.salesQueries.sales(since), this.salesQueries.sales(previousSince, since), this.salesQueries.ordersByStatus(),
      this.inventoryQueries.movementsSince(since), this.inventoryQueries.inventory(), this.inventoryQueries.expiringUntil(expiryHorizon),
      this.salesQueries.breakdown(since, 'origin'), this.salesQueries.breakdown(since, 'paymentMethod'), this.salesQueries.topProducts(since),
    ]);
    return {
      period: { days, since: since.toISOString() }, sales: salesSummary(sales, previous),
      salesByOrigin: origins, salesByPayment: payments, topProducts, movements, inventory, expiring, ordersByStatus: byStatus,
    };
  }

  async dailyRevenue(days: number): Promise<{ date: string; revenue: number; orders: number }[]> {
    const since = new Date(); since.setDate(since.getDate() - days + 1); since.setHours(0, 0, 0, 0);
    const rows = await this.salesQueries.dailyRevenueRows(since);
    const today = new Date(); today.setHours(23, 59, 59, 999);
    return fillDailyRevenue(rows, since, today);
  }
}
