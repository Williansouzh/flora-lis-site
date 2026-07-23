import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, Model, Types } from 'mongoose';
import {
  CONFIGURATION_LIST_LIMIT,
  SAFETY_LIST_LIMIT,
} from 'src/common/collection-limits';
import { StockLot, StockLotDocument } from './schemas/stock-lot.schema';

@Injectable()
export class StockLotRepository {
  constructor(
    @InjectModel(StockLot.name)
    private readonly model: Model<StockLotDocument>,
  ) {}

  create(data: Partial<StockLot>): Promise<StockLotDocument> {
    return this.model.create(data);
  }

  /** Todos os lotes de um produto (mais recentes primeiro), para exibição. */
  listByProduct(productId: string): Promise<StockLotDocument[]> {
    return this.model
      .find({ productId: new Types.ObjectId(productId) })
      .sort({ createdAt: -1 })
      .limit(SAFETY_LIST_LIMIT)
      .exec();
  }

  /**
   * Lotes ainda disponíveis de um produto, ordenados para consumo FEFO:
   * primeiro os que vencem antes; lotes sem validade (`null`) vão por último.
   */
  async findConsumableByProduct(
    productId: string,
    session?: ClientSession,
  ): Promise<StockLotDocument[]> {
    const lots = await this.model
      .find({ productId: new Types.ObjectId(productId), quantity: { $gt: 0 } })
      .session(session ?? null)
      .exec();
    return lots.sort((a, b) => {
      if (a.expiresAt && b.expiresAt) {
        return a.expiresAt.getTime() - b.expiresAt.getTime();
      }
      if (a.expiresAt) return -1; // datado antes de não-datado
      if (b.expiresAt) return 1;
      return a.createdAt.getTime() - b.createdAt.getTime(); // FIFO entre não-datados
    });
  }

  /** Lotes ativos que vencem até `before` (alerta de perecibilidade). */
  listExpiring(
    before: Date,
    limit = CONFIGURATION_LIST_LIMIT,
  ): Promise<StockLotDocument[]> {
    return this.model
      .find({
        quantity: { $gt: 0 },
        expiresAt: { $ne: null, $lte: before },
      })
      .sort({ expiresAt: 1 })
      .limit(Math.min(limit, CONFIGURATION_LIST_LIMIT))
      .exec();
  }

  /** Consome `qty` de um lote de forma atômica (só se houver saldo no lote). */
  consume(
    lotId: string,
    qty: number,
    session?: ClientSession,
  ): Promise<StockLotDocument | null> {
    return this.model
      .findOneAndUpdate(
        { _id: lotId, quantity: { $gte: qty } },
        { $inc: { quantity: -qty } },
        { new: true, session },
      )
      .exec();
  }
}
