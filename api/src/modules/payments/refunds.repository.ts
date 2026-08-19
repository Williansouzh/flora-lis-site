import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import {
  Refund,
  RefundActorType,
  RefundDocument,
  RefundLedgerMethod,
  RefundScope,
} from './schemas/refund.schema';

export interface RequestRefundInput {
  intentId: string;
  orderId: string;
  idempotencyKey: string;
  scope: RefundScope;
  method: RefundLedgerMethod;
  amount: number;
  currency: string;
  actorType: RefundActorType;
  actorId: string;
  reason: string;
}

@Injectable()
export class RefundsRepository {
  constructor(
    @InjectModel(Refund.name)
    private readonly model: Model<RefundDocument>,
  ) {}

  /** Abre a devolução uma única vez por chave de comando. */
  async request(
    input: RequestRefundInput,
  ): Promise<{ refund: RefundDocument; created: boolean }> {
    const existing = await this.findByIdempotencyKey(input.idempotencyKey);
    if (existing) return { refund: existing, created: false };

    try {
      const [refund] = await this.model.create([input]);
      return { refund, created: true };
    } catch (err) {
      if ((err as { code?: number }).code !== 11000) throw err;
      const raced = await this.findByIdempotencyKey(input.idempotencyKey);
      if (!raced) throw err;
      return { refund: raced, created: false };
    }
  }

  findByIdempotencyKey(idempotencyKey: string): Promise<RefundDocument | null> {
    return this.model.findOne({ idempotencyKey }).exec();
  }

  findByOrder(orderId: string): Promise<RefundDocument[]> {
    return this.model.find({ orderId }).sort({ createdAt: 1 }).exec();
  }

  complete(
    id: string,
    providerRefundId: string | null,
  ): Promise<RefundDocument | null> {
    return this.model
      .findOneAndUpdate(
        { _id: id, status: 'requested' },
        {
          $set: {
            status: 'completed',
            providerRefundId,
            completedAt: new Date(),
            lastError: '',
          },
        },
        { new: true },
      )
      .exec();
  }

  fail(id: string, message: string): Promise<RefundDocument | null> {
    return this.model
      .findOneAndUpdate(
        { _id: id, status: 'requested' },
        { $set: { status: 'failed', lastError: message } },
        { new: true },
      )
      .exec();
  }
}
