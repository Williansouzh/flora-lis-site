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

  create(data: Partial<StockMovement>): Promise<StockMovementDocument> {
    return this.model.create(data);
  }

  createMany(
    data: Partial<StockMovement>[],
    session?: ClientSession,
  ): Promise<unknown> {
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
}
