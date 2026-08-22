import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Order, OrderDocument } from '../orders/schemas/order.schema';
import { emptySalesAggregate, type DailyRevenue, type SalesAggregate } from './metrics-model';
import { storeTimeZone } from 'src/common/store-time';

@Injectable()
export class MetricsSalesQueryService {
  constructor(@InjectModel(Order.name) private readonly orders: Model<OrderDocument>) {}

  async sales(since: Date, before?: Date): Promise<SalesAggregate> {
    const [row] = await this.orders.aggregate<SalesAggregate>([
      { $match: {
        createdAt: { $gte: since, ...(before ? { $lt: before } : {}) },
        status: { $ne: 'cancelado' }, paymentStatus: 'approved',
      } },
      { $facet: {
        totals: [{ $group: {
          _id: null, grossRevenue: { $sum: '$subtotal' }, discounts: { $sum: { $ifNull: ['$discount', 0] } },
          refunds: { $sum: { $ifNull: ['$refundedAmount', 0] } },
          revenue: { $sum: { $subtract: ['$total', { $ifNull: ['$refundedAmount', 0] }] } },
        } }],
        itemTotals: [{ $unwind: '$items' }, { $group: {
          _id: null, units: { $sum: '$items.quantity' },
          cogs: { $sum: { $multiply: [{ $ifNull: ['$items.unitCost', 0] }, '$items.quantity'] } },
        } }],
        count: [{ $count: 'orders' }],
      } },
      { $project: {
        orders: { $ifNull: [{ $arrayElemAt: ['$count.orders', 0] }, 0] },
        revenue: { $ifNull: [{ $arrayElemAt: ['$totals.revenue', 0] }, 0] },
        grossRevenue: { $ifNull: [{ $arrayElemAt: ['$totals.grossRevenue', 0] }, 0] },
        discounts: { $ifNull: [{ $arrayElemAt: ['$totals.discounts', 0] }, 0] },
        refunds: { $ifNull: [{ $arrayElemAt: ['$totals.refunds', 0] }, 0] },
        cogs: { $ifNull: [{ $arrayElemAt: ['$itemTotals.cogs', 0] }, 0] },
        units: { $ifNull: [{ $arrayElemAt: ['$itemTotals.units', 0] }, 0] },
      } },
    ]);
    return row ?? emptySalesAggregate();
  }

  async breakdown(since: Date, field: 'origin' | 'paymentMethod') {
    const rows = await this.orders.aggregate<{ _id: string; orders: number; revenue: number }>([
      { $match: { createdAt: { $gte: since }, status: { $ne: 'cancelado' }, paymentStatus: 'approved' } },
      { $group: { _id: `$${field}`, orders: { $sum: 1 },
        revenue: { $sum: { $subtract: ['$total', { $ifNull: ['$refundedAmount', 0] }] } } } },
      { $sort: { revenue: -1 } },
    ]);
    return Object.fromEntries(rows.map((row) => [row._id || 'não informado', { orders: row.orders, revenue: row.revenue }]));
  }

  topProducts(since: Date) {
    return this.orders.aggregate<{ productId: string; name: string; units: number; revenue: number; profit: number }>([
      { $match: { createdAt: { $gte: since }, status: { $ne: 'cancelado' }, paymentStatus: 'approved' } },
      { $unwind: '$items' },
      { $group: {
        _id: '$items.productId', name: { $first: '$items.name' }, units: { $sum: '$items.quantity' },
        revenue: { $sum: { $multiply: ['$items.unitPrice', '$items.quantity'] } },
        cost: { $sum: { $multiply: [{ $ifNull: ['$items.unitCost', 0] }, '$items.quantity'] } },
      } },
      { $project: { _id: 0, productId: '$_id', name: 1, units: 1, revenue: 1, profit: { $subtract: ['$revenue', '$cost'] } } },
      { $sort: { revenue: -1 } }, { $limit: 10 },
    ]);
  }

  async ordersByStatus(): Promise<Record<string, number>> {
    const rows = await this.orders.aggregate<{ _id: string; n: number }>([
      { $group: { _id: '$status', n: { $sum: 1 } } },
    ]);
    return Object.fromEntries(rows.map((row) => [row._id, row.n]));
  }

  dailyRevenueRows(since: Date): Promise<DailyRevenue[]> {
    return this.orders.aggregate<DailyRevenue>([
      { $match: { createdAt: { $gte: since }, status: { $ne: 'cancelado' }, paymentStatus: 'approved' } },
      { $group: {
        _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: storeTimeZone() } },
        revenue: { $sum: { $subtract: ['$total', { $ifNull: ['$refundedAmount', 0] }] } }, orders: { $sum: 1 },
      } },
      { $project: { _id: 0, date: '$_id', revenue: 1, orders: 1 } }, { $sort: { date: 1 } },
    ]);
  }
}
