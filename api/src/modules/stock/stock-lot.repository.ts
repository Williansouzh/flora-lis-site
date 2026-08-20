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

  async create(
    data: Partial<StockLot>,
    session?: ClientSession,
  ): Promise<StockLotDocument> {
    const [created] = await this.model.create([data], { session });
    return created;
  }

  /** Lotes com saldo do item/local, para o planner FEFO decidir a ordem. */
  findAllocatable(
    inventoryItemId: Types.ObjectId,
    locationId: Types.ObjectId,
    session?: ClientSession,
  ): Promise<StockLotDocument[]> {
    return this.model
      .find({ inventoryItemId, locationId, quantity: { $gt: 0 } })
      .session(session ?? null)
      .exec();
  }

  /**
   * Consome uma quantidade do lote com compare-and-swap. Retorna null quando
   * outra saída chegou primeiro — quem chamou precisa refazer o plano em vez
   * de assumir que consumiu.
   */
  consumeAtomically(
    lotId: Types.ObjectId,
    quantity: number,
    expectedVersion: number,
    session?: ClientSession,
  ): Promise<StockLotDocument | null> {
    return this.model
      .findOneAndUpdate(
        { _id: lotId, version: expectedVersion, quantity: { $gte: quantity } },
        { $inc: { quantity: -quantity, version: 1 } },
        { new: true, session },
      )
      .exec();
  }

  /** Devolve ao lote o que uma alocação parcial já havia consumido. */
  restore(
    lotId: Types.ObjectId,
    quantity: number,
    session?: ClientSession,
  ): Promise<StockLotDocument | null> {
    return this.model
      .findOneAndUpdate(
        { _id: lotId },
        { $inc: { quantity, version: 1 } },
        { new: true, session },
      )
      .exec();
  }

  /**
   * Quanto do item ainda serve para entregar em `targetDate`. Lote que vence
   * ANTES da data prometida não conta: flor que murcha na véspera não é
   * estoque disponível para aquele pedido (regra floral 4).
   */
  async sumUsableByItem(
    inventoryItemId: Types.ObjectId,
    locationId: Types.ObjectId,
    targetDate: Date,
  ): Promise<number> {
    const [row] = await this.model
      .aggregate<{ total: number }>([
        {
          $match: {
            inventoryItemId,
            locationId,
            quantity: { $gt: 0 },
            $or: [{ expiresAt: null }, { expiresAt: { $gte: targetDate } }],
          },
        },
        { $group: { _id: null, total: { $sum: '$quantity' } } },
      ])
      .exec();
    return row?.total ?? 0;
  }

  /**
   * Totais de lote de um produto: o que ainda existe e o que já foi recebido.
   * `received` distingue "produto sem lote nenhum" de "lotes zerados" — só o
   * segundo é divergência.
   */
  async totalsByProduct(
    productId: Types.ObjectId,
  ): Promise<{ available: number; received: number }> {
    const [row] = await this.model
      .aggregate<{ available: number; received: number }>([
        { $match: { productId } },
        {
          $group: {
            _id: null,
            available: { $sum: '$quantity' },
            received: { $sum: '$initialQuantity' },
          },
        },
      ])
      .exec();
    return { available: row?.available ?? 0, received: row?.received ?? 0 };
  }

  /** Todos os lotes de um produto (mais recentes primeiro), para exibição. */
  listByProduct(productId: string): Promise<StockLotDocument[]> {
    return this.model
      .find({ productId: new Types.ObjectId(productId) })
      .sort({ createdAt: -1 })
      .limit(SAFETY_LIST_LIMIT)
      .exec();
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
}
