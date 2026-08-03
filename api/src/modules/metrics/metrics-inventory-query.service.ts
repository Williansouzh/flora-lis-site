import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Product, ProductDocument } from '../products/schemas/product.schema';
import { StockMovement, StockMovementDocument } from '../stock/schemas/stock-movement.schema';
import { StockLot, StockLotDocument } from '../stock/schemas/stock-lot.schema';
import type { StockMetrics } from './metrics-model';

@Injectable()
export class MetricsInventoryQueryService {
  constructor(
    @InjectModel(Product.name) private readonly products: Model<ProductDocument>,
    @InjectModel(StockMovement.name) private readonly movements: Model<StockMovementDocument>,
    @InjectModel(StockLot.name) private readonly lots: Model<StockLotDocument>,
  ) {}

  async movementsSince(since: Date): Promise<StockMetrics['movements']> {
    const rows = await this.movements.aggregate<{ _id: string; units: number }>([
      { $match: { createdAt: { $gte: since } } },
      { $group: { _id: '$type', units: { $sum: { $abs: '$delta' } } } },
    ]);
    const result = { entrada: 0, venda: 0, perda: 0, ajuste: 0 };
    for (const row of rows) if (row._id in result) result[row._id as keyof typeof result] = row.units;
    return result;
  }

  async inventory(): Promise<StockMetrics['inventory']> {
    const [row] = await this.products.aggregate<StockMetrics['inventory']>([
      { $group: {
        _id: null, products: { $sum: 1 }, units: { $sum: '$stock' },
        valuationCost: { $sum: { $multiply: ['$stock', { $ifNull: ['$cost', 0] }] } },
        valuationRetail: { $sum: { $multiply: ['$stock', { $ifNull: ['$discountPrice', '$price'] }] } },
        lowStock: { $sum: { $cond: [{ $lte: ['$stock', '$lowStockThreshold'] }, 1, 0] } },
        outOfStock: { $sum: { $cond: [{ $eq: ['$stock', 0] }, 1, 0] } },
      } },
    ]);
    return row ?? { products: 0, units: 0, valuationCost: 0, valuationRetail: 0, lowStock: 0, outOfStock: 0 };
  }

  async expiringUntil(horizon: Date): Promise<StockMetrics['expiring']> {
    const [row] = await this.lots.aggregate<{ lots: number; units: number }>([
      { $match: { quantity: { $gt: 0 }, expiresAt: { $ne: null, $lte: horizon } } },
      { $group: { _id: null, lots: { $sum: 1 }, units: { $sum: '$quantity' } } },
    ]);
    return row ? { lots: row.lots, units: row.units } : { lots: 0, units: 0 };
  }
}
