import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Order, OrderDocument, PaymentRail } from './schemas/order.schema';

/** Persistência atômica da saga que cria e reconcilia cobranças. */
@Injectable()
export class OrderPaymentInitializationRepository {
  constructor(
    @InjectModel(Order.name) private readonly model: Model<OrderDocument>,
  ) {}

  claim(
    id: string,
    leaseUntil: Date,
    force = false,
  ): Promise<OrderDocument | null> {
    const now = new Date();
    const due = force
      ? []
      : [{
          $or: [
            { paymentInitializationNextAttemptAt: null },
            { paymentInitializationNextAttemptAt: { $exists: false } },
            { paymentInitializationNextAttemptAt: { $lte: now } },
          ],
        }];
    return this.model
      .findOneAndUpdate(
        {
          _id: id,
          $and: [
            {
              $or: [
                { paymentInitializationStatus: 'pending' },
                { paymentInitializationStatus: 'failed' },
                { paymentInitializationStatus: { $exists: false } },
                {
                  paymentInitializationStatus: 'processing',
                  paymentInitializationLeaseUntil: { $lte: now },
                },
              ],
            },
            {
              $or: [
                { pixCode: '' }, { pixCode: null }, { pixCode: { $exists: false } },
              ],
            },
            {
              $or: [
                { gatewayPaymentId: null },
                { gatewayPaymentId: '' },
                { gatewayPaymentId: { $exists: false } },
              ],
            },
            ...due,
          ],
        },
        {
          $set: {
            paymentInitializationStatus: 'processing',
            paymentInitializationLeaseUntil: leaseUntil,
            paymentInitializationNextAttemptAt: null,
          },
          $inc: { paymentInitializationAttempts: 1 },
        },
        { new: true },
      )
      .exec();
  }

  complete(
    id: string,
    input: {
      pixCode: string;
      gatewayPaymentId: string | null;
      paymentRail: PaymentRail;
      fallbackUsed: boolean;
      fallbackReason?: string;
    },
  ): Promise<OrderDocument | null> {
    return this.model
      .findOneAndUpdate(
        { _id: id, paymentInitializationStatus: 'processing' },
        {
          $set: {
            pixCode: input.pixCode,
            gatewayPaymentId: input.gatewayPaymentId,
            paymentRail: input.paymentRail,
            paymentFallbackUsed: input.fallbackUsed,
            paymentInitializationStatus: 'ready',
            paymentInitializationLeaseUntil: null,
            paymentInitializationNextAttemptAt: null,
            paymentInitializationLastError: input.fallbackReason ?? '',
            paymentReconciliationIssue: null,
          },
        },
        { new: true },
      )
      .exec();
  }

  fail(
    id: string,
    message: string,
    nextAttemptAt: Date,
  ): Promise<OrderDocument | null> {
    return this.model
      .findOneAndUpdate(
        { _id: id, paymentInitializationStatus: 'processing' },
        {
          $set: {
            paymentInitializationStatus: 'failed',
            paymentInitializationLeaseUntil: null,
            paymentInitializationNextAttemptAt: nextAttemptAt,
            paymentInitializationLastError: message,
            paymentReconciliationIssue: 'payment_initialization_failed',
          },
        },
        { new: true },
      )
      .exec();
  }

  findDue(limit = 25): Promise<OrderDocument[]> {
    const now = new Date();
    const stalePending = new Date(now.getTime() - 30_000);
    return this.model
      .find({
        $or: [
          { paymentInitializationStatus: 'pending', createdAt: { $lte: stalePending } },
          { paymentInitializationStatus: 'failed', paymentInitializationNextAttemptAt: { $lte: now } },
          { paymentInitializationStatus: 'processing', paymentInitializationLeaseUntil: { $lte: now } },
        ],
      })
      .sort({ paymentInitializationNextAttemptAt: 1, createdAt: 1 })
      .limit(limit)
      .exec();
  }

  findReconciliationDue(limit = 50): Promise<OrderDocument[]> {
    const now = Date.now();
    const createdBefore = new Date(now - 2 * 60_000);
    const checkedBefore = new Date(now - 10 * 60_000);
    return this.model
      .find({
        gatewayPaymentId: { $type: 'string', $ne: '' },
        createdAt: { $lte: createdBefore },
        $and: [
          { $or: [{ paymentStatus: 'pending' }, { paymentStatus: { $exists: false } }] },
          {
            $or: [
              { paymentLastCheckedAt: null },
              { paymentLastCheckedAt: { $exists: false } },
              { paymentLastCheckedAt: { $lte: checkedBefore } },
            ],
          },
        ],
      })
      .sort({ paymentLastCheckedAt: 1, createdAt: 1 })
      .limit(limit)
      .exec();
  }

  markChecked(id: string, checkedAt: Date): Promise<OrderDocument | null> {
    return this.model
      .findByIdAndUpdate(
        id,
        { $set: { paymentLastCheckedAt: checkedAt } },
        { new: true },
      )
      .exec();
  }
}
