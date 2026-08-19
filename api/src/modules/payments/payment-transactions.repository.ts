import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, Model } from 'mongoose';
import {
  PaymentEvidence,
  PaymentTransaction,
  PaymentTransactionActorType,
  PaymentTransactionDocument,
  PaymentTransactionSource,
  PaymentTransactionStatus,
} from './schemas/payment-transaction.schema';
import { PaymentIntentRail } from './schemas/payment-intent.schema';

export interface RecordTransactionInput {
  intentId: string;
  orderId: string;
  idempotencyKey: string;
  status: PaymentTransactionStatus;
  source: PaymentTransactionSource;
  rail: PaymentIntentRail | null;
  providerPaymentId: string | null;
  providerStatus: string;
  actorType: PaymentTransactionActorType;
  actorId: string;
  externalId: string | null;
  evidence: PaymentEvidence | null;
  amount: number;
  currency: string;
  observedAt: Date;
}

@Injectable()
export class PaymentTransactionsRepository {
  constructor(
    @InjectModel(PaymentTransaction.name)
    private readonly model: Model<PaymentTransactionDocument>,
  ) {}

  /**
   * Grava o fato uma única vez. `created: false` significa entrega repetida do
   * mesmo evento — quem chamou não deve somar valor nem publicar evento.
   */
  async record(
    input: RecordTransactionInput,
    session?: ClientSession,
  ): Promise<{ transaction: PaymentTransactionDocument; created: boolean }> {
    const existing = await this.findByIdempotencyKey(
      input.idempotencyKey,
      session,
    );
    if (existing) return { transaction: existing, created: false };

    try {
      const [transaction] = await this.model.create([input], { session });
      return { transaction, created: true };
    } catch (err) {
      if ((err as { code?: number }).code !== 11000) throw err;
      const raced = await this.findByIdempotencyKey(
        input.idempotencyKey,
        session,
      );
      if (!raced) throw err;
      return { transaction: raced, created: false };
    }
  }

  findByIdempotencyKey(
    idempotencyKey: string,
    session?: ClientSession,
  ): Promise<PaymentTransactionDocument | null> {
    const query = this.model.findOne({ idempotencyKey });
    if (session) query.session(session);
    return query.exec();
  }

  findByIntent(intentId: string): Promise<PaymentTransactionDocument[]> {
    return this.model.find({ intentId }).sort({ createdAt: 1 }).exec();
  }

  /** Soma confirmada do ledger — base da reconciliação com a projeção. */
  async sumPaidByIntent(intentId: string): Promise<number> {
    const [row] = await this.model
      .aggregate<{ total: number }>([
        { $match: { intentId, status: 'paid' } },
        { $group: { _id: null, total: { $sum: '$amount' } } },
      ])
      .exec();
    return row?.total ?? 0;
  }
}
