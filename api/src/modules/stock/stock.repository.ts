import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, Model, Types } from 'mongoose';
import {
  StockMovement,
  StockMovementDocument,
} from './schemas/stock-movement.schema';

@Injectable()
export class StockRepository {
  constructor(
    @InjectModel(StockMovement.name)
    private readonly model: Model<StockMovementDocument>,
  ) {}

  async create(
    data: Partial<StockMovement>,
    session?: ClientSession,
  ): Promise<StockMovementDocument> {
    const [created] = await this.model.create([data], { session });
    return created;
  }

  createMany(
    data: Partial<StockMovement>[],
    session?: ClientSession,
  ): Promise<StockMovementDocument[]> {
    return this.model.insertMany(data, { session });
  }

  listByProduct(productId: string, limit = 100): Promise<StockMovementDocument[]> {
    return this.model
      .find({ productId: new Types.ObjectId(productId) })
      .sort({ createdAt: -1 })
      .limit(limit)
      .exec();
  }

  listAll(limit = 200): Promise<StockMovementDocument[]> {
    return this.model.find().sort({ createdAt: -1 }).limit(limit).exec();
  }

  /**
   * Soma dos deltas de um item/local — o saldo que o ledger sustenta. É a
   * base do rebuild e da leitura de diagnóstico: a projection só é confiável
   * enquanto reproduzir este número.
   */
  async sumDeltas(
    inventoryItemId: Types.ObjectId,
    locationId: Types.ObjectId,
    session?: ClientSession,
  ): Promise<number> {
    const [row] = await this.model
      .aggregate<{ total: number }>([
        { $match: { inventoryItemId, locationId } },
        { $group: { _id: null, total: { $sum: '$delta' } } },
      ])
      .session(session ?? null)
      .exec();
    return row?.total ?? 0;
  }
}
