import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  BouquetPreview,
  BouquetPreviewState,
  Order,
  OrderDocument,
  OrderStatus,
} from './schemas/order.schema';

/**
 * Escritas da aprovação do buquê. Todas condicionais: a resposta do comprador
 * e a varredura do prazo disputam a mesma rodada, e só uma pode vencer.
 */
@Injectable()
export class BouquetPreviewRepository {
  constructor(
    @InjectModel(Order.name) private readonly model: Model<OrderDocument>,
  ) {}

  /**
   * Abre uma rodada nova. A anterior que ainda esperava resposta vira
   * `replaced` — em duas escritas porque o Mongo não aceita `$set` num item e
   * `$push` no mesmo array numa operação só.
   */
  async open(
    orderId: string,
    allowedStatuses: readonly OrderStatus[],
    preview: Omit<BouquetPreview, 'state' | 'customerComment' | 'decidedAt' | 'decidedBy'> & {
      state?: BouquetPreviewState;
      decidedAt?: Date | null;
      decidedBy?: string;
    },
  ): Promise<OrderDocument | null> {
    const now = new Date();
    await this.model
      .updateOne(
        { _id: orderId, status: { $in: allowedStatuses } },
        {
          $set: {
            'bouquetPreviews.$[open].state': 'replaced',
            'bouquetPreviews.$[open].decidedAt': now,
            'bouquetPreviews.$[open].decidedBy': 'system',
          },
        },
        { arrayFilters: [{ 'open.state': 'awaiting' }] },
      )
      .exec();
    return this.model
      .findOneAndUpdate(
        { _id: orderId, status: { $in: allowedStatuses } },
        {
          $push: {
            bouquetPreviews: {
              customerComment: '',
              decidedAt: null,
              decidedBy: '',
              state: 'awaiting',
              ...preview,
            },
          },
        },
        { new: true },
      )
      .exec();
  }

  /** Resposta do comprador: só vale para a rodada aberta e dentro do prazo. */
  decide(
    orderId: string,
    previewId: Types.ObjectId,
    state: 'approved' | 'changes_requested',
    comment: string,
    now: Date,
  ): Promise<OrderDocument | null> {
    return this.model
      .findOneAndUpdate(
        {
          _id: orderId,
          bouquetPreviews: {
            $elemMatch: {
              _id: previewId,
              state: 'awaiting',
              expiresAt: { $gt: now },
            },
          },
        },
        {
          $set: {
            'bouquetPreviews.$.state': state,
            'bouquetPreviews.$.customerComment': comment,
            'bouquetPreviews.$.decidedAt': now,
            'bouquetPreviews.$.decidedBy': 'customer',
          },
        },
        { new: true },
      )
      .exec();
  }

  /** Loja libera o envio a partir de uma rodada que ainda não liberava. */
  release(
    orderId: string,
    previewId: Types.ObjectId,
    by: string,
    now: Date,
  ): Promise<OrderDocument | null> {
    return this.model
      .findOneAndUpdate(
        {
          _id: orderId,
          bouquetPreviews: {
            $elemMatch: {
              _id: previewId,
              state: { $in: ['awaiting', 'changes_requested', 'expired'] },
            },
          },
        },
        {
          $set: {
            'bouquetPreviews.$.state': 'released',
            'bouquetPreviews.$.decidedAt': now,
            'bouquetPreviews.$.decidedBy': by,
          },
        },
        { new: true },
      )
      .exec();
  }

  /** Pedidos com rodada aberta e prazo vencido — alvo da varredura. */
  findExpired(now: Date, limit: number): Promise<OrderDocument[]> {
    return this.model
      .find({
        bouquetPreviews: {
          $elemMatch: { state: 'awaiting', expiresAt: { $lte: now } },
        },
      })
      .limit(limit)
      .exec();
  }

  /** Vence a rodada; `null` se o comprador respondeu no último instante. */
  expire(
    orderId: string,
    previewId: Types.ObjectId,
    now: Date,
  ): Promise<OrderDocument | null> {
    return this.model
      .findOneAndUpdate(
        {
          _id: orderId,
          bouquetPreviews: {
            $elemMatch: {
              _id: previewId,
              state: 'awaiting',
              expiresAt: { $lte: now },
            },
          },
        },
        {
          $set: {
            'bouquetPreviews.$.state': 'expired',
            'bouquetPreviews.$.decidedAt': now,
            'bouquetPreviews.$.decidedBy': 'system',
          },
        },
        { new: true },
      )
      .exec();
  }
}
