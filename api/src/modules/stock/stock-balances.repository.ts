import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, Model, Types } from 'mongoose';
import {
  StockBalance,
  StockBalanceDocument,
} from './schemas/stock-balance.schema';

@Injectable()
export class StockBalancesRepository {
  constructor(
    @InjectModel(StockBalance.name)
    private readonly model: Model<StockBalanceDocument>,
  ) {}

  /** Itens de inventário que já têm saldo projetado. */
  distinctItemsWithBalance(): Promise<Types.ObjectId[]> {
    return this.model.distinct('inventoryItemId').exec() as Promise<
      Types.ObjectId[]
    >;
  }

  findOne(
    inventoryItemId: Types.ObjectId,
    locationId: Types.ObjectId,
    session?: ClientSession,
  ): Promise<StockBalanceDocument | null> {
    return this.model
      .findOne({ inventoryItemId, locationId })
      .session(session ?? null)
      .exec();
  }

  findByItem(inventoryItemId: Types.ObjectId): Promise<StockBalanceDocument[]> {
    return this.model.find({ inventoryItemId }).sort({ createdAt: 1 }).exec();
  }

  /** Cria a linha zerada uma única vez; replay devolve a existente. */
  async ensure(
    inventoryItemId: Types.ObjectId,
    locationId: Types.ObjectId,
    session?: ClientSession,
  ): Promise<StockBalanceDocument> {
    const existing = await this.findOne(inventoryItemId, locationId, session);
    if (existing) return existing;

    try {
      const [created] = await this.model.create(
        [
          {
            inventoryItemId,
            locationId,
            onHand: 0,
            reserved: 0,
            available: 0,
            version: 0,
          },
        ],
        { session },
      );
      return created;
    } catch (err) {
      if ((err as { code?: number }).code !== 11000) throw err;
      const raced = await this.findOne(inventoryItemId, locationId, session);
      if (!raced) throw err;
      return raced;
    }
  }

  /**
   * Aplica o delta com compare-and-swap na `version`. Saída maior que o saldo
   * não é aplicada: a projection nunca fica negativa, e a recusa vira
   * divergência observável em vez de número impossível.
   */
  applyDelta(
    inventoryItemId: Types.ObjectId,
    locationId: Types.ObjectId,
    delta: number,
    expectedVersion: number,
    occurredAt: Date,
    session?: ClientSession,
  ): Promise<StockBalanceDocument | null> {
    return this.model
      .findOneAndUpdate(
        {
          inventoryItemId,
          locationId,
          version: expectedVersion,
          ...(delta < 0 ? { onHand: { $gte: -delta } } : {}),
        },
        {
          $inc: { onHand: delta, available: delta, version: 1 },
          $set: { lastMovementAt: occurredAt },
        },
        { new: true, session },
      )
      .exec();
  }

  /**
   * Segura quantidade para uma reserva. O `$expr` garante que o disponível
   * (`onHand - reserved`) cobre o pedido: reserva concorrente não gera
   * oversell nem disponível negativo.
   */
  hold(
    inventoryItemId: Types.ObjectId,
    locationId: Types.ObjectId,
    quantity: number,
    expectedVersion: number,
    session?: ClientSession,
  ): Promise<StockBalanceDocument | null> {
    return this.model
      .findOneAndUpdate(
        {
          inventoryItemId,
          locationId,
          version: expectedVersion,
          $expr: { $gte: [{ $subtract: ['$onHand', '$reserved'] }, quantity] },
        },
        {
          $inc: { reserved: quantity, available: -quantity, version: 1 },
        },
        { new: true, session },
      )
      .exec();
  }

  /**
   * A reserva virou saída: sai do `reserved` e do `onHand` ao mesmo tempo, e
   * por isso o disponível não muda — ele já havia descontado no hold.
   */
  commitHold(
    inventoryItemId: Types.ObjectId,
    locationId: Types.ObjectId,
    quantity: number,
    expectedVersion: number,
    occurredAt: Date,
    session?: ClientSession,
  ): Promise<StockBalanceDocument | null> {
    return this.model
      .findOneAndUpdate(
        {
          inventoryItemId,
          locationId,
          version: expectedVersion,
          reserved: { $gte: quantity },
          onHand: { $gte: quantity },
        },
        {
          $inc: { reserved: -quantity, onHand: -quantity, version: 1 },
          $set: { lastMovementAt: occurredAt },
        },
        { new: true, session },
      )
      .exec();
  }

  /** Reserva devolvida (liberada ou expirada): o disponível volta. */
  releaseHold(
    inventoryItemId: Types.ObjectId,
    locationId: Types.ObjectId,
    quantity: number,
    expectedVersion: number,
    session?: ClientSession,
  ): Promise<StockBalanceDocument | null> {
    return this.model
      .findOneAndUpdate(
        {
          inventoryItemId,
          locationId,
          version: expectedVersion,
          reserved: { $gte: quantity },
        },
        {
          $inc: { reserved: -quantity, available: quantity, version: 1 },
        },
        { new: true, session },
      )
      .exec();
  }

  /** Reescreve o saldo a partir do ledger (rebuild/reconciliação). */
  rebuild(
    inventoryItemId: Types.ObjectId,
    locationId: Types.ObjectId,
    onHand: number,
    session?: ClientSession,
  ): Promise<StockBalanceDocument | null> {
    return this.model
      .findOneAndUpdate(
        { inventoryItemId, locationId },
        [
          {
            $set: {
              onHand,
              available: { $subtract: [onHand, '$reserved'] },
              version: { $add: ['$version', 1] },
            },
          },
        ],
        { new: true, session },
      )
      .exec();
  }
}
