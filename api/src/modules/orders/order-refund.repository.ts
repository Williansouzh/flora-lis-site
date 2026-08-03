import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Order, OrderDocument } from './schemas/order.schema';

/** Escritas atômicas e seleção de recuperação para reembolsos e resoluções. */
@Injectable()
export class OrderRefundRepository {
  constructor(
    @InjectModel(Order.name) private readonly model: Model<OrderDocument>,
  ) {}

  claim(id: string, leaseUntil: Date): Promise<OrderDocument | null> {
    const now = new Date();
    return this.model
      .findOneAndUpdate(
        {
          _id: id,
          paymentStatus: 'approved',
          gatewayPaymentId: { $type: 'string', $ne: '' },
          status: { $in: ['pendente', 'confirmado', 'em_preparo', 'em_entrega', 'cancelado'] },
          $or: [
            { refundStatus: 'not_required' },
            { refundStatus: 'failed' },
            { refundStatus: { $exists: false } },
            { refundStatus: 'processing', refundLeaseUntil: { $lte: now } },
          ],
        },
        {
          $set: {
            refundStatus: 'processing',
            refundRequestedAt: now,
            refundLeaseUntil: leaseUntil,
            refundNextAttemptAt: null,
            refundLastError: '',
          },
          $inc: { refundAttempts: 1 },
        },
        { new: true },
      )
      .exec();
  }

  complete(id: string, gatewayRefundId: string): Promise<OrderDocument | null> {
    return this.model
      .findOneAndUpdate(
        { _id: id, refundStatus: 'processing' },
        {
          $set: {
            refundStatus: 'refunded',
            gatewayRefundId,
            refundCompletedAt: new Date(),
            refundLeaseUntil: null,
            refundNextAttemptAt: null,
            refundLastError: '',
            paymentReconciliationIssue: null,
          },
        },
        { new: true },
      )
      .exec();
  }

  fail(id: string, message: string, nextAttemptAt: Date): Promise<OrderDocument | null> {
    return this.model
      .findOneAndUpdate(
        { _id: id, refundStatus: 'processing' },
        {
          $set: {
            refundStatus: 'failed',
            refundLeaseUntil: null,
            refundNextAttemptAt: nextAttemptAt,
            refundLastError: message,
            paymentReconciliationIssue: 'refund_failed',
          },
        },
        { new: true },
      )
      .exec();
  }

  reserveAmount(id: string, amount: number): Promise<OrderDocument | null> {
    return this.model
      .findOneAndUpdate(
        { _id: id, $expr: { $lte: [{ $add: ['$refundedAmount', amount] }, '$total'] } },
        { $inc: { refundedAmount: amount } },
        { new: true },
      )
      .exec();
  }

  async releaseAmount(id: string, amount: number): Promise<void> {
    await this.model
      .updateOne({ _id: id }, { $inc: { refundedAmount: -amount } })
      .exec();
  }

  pushResolution(
    id: string,
    resolution: Record<string, unknown>,
  ): Promise<OrderDocument | null> {
    return this.model
      .findByIdAndUpdate(id, { $push: { resolutions: resolution } }, { new: true })
      .exec();
  }

  findDueForRecovery(limit = 25): Promise<OrderDocument[]> {
    const now = new Date();
    const cancellable = ['pendente', 'confirmado', 'em_preparo', 'em_entrega'];
    return this.model
      .find({
        paymentStatus: 'approved',
        gatewayPaymentId: { $type: 'string', $ne: '' },
        $or: [
          { refundStatus: 'processing', refundLeaseUntil: { $lte: now } },
          { refundStatus: 'failed', refundNextAttemptAt: { $lte: now } },
          { refundStatus: 'refunded', status: { $in: cancellable } },
          {
            status: 'cancelado',
            paymentReconciliationIssue: 'approved_after_order_cancelled',
            $or: [
              { refundStatus: 'not_required' },
              { refundStatus: { $exists: false } },
            ],
          },
        ],
      })
      .sort({ refundNextAttemptAt: 1, refundRequestedAt: 1 })
      .limit(limit)
      .exec();
  }

  markUnavailable(id: string, message: string): Promise<OrderDocument | null> {
    return this.model
      .findByIdAndUpdate(
        id,
        {
          $set: {
            refundStatus: 'failed',
            refundLastError: message,
            paymentReconciliationIssue: 'refund_failed',
          },
          $inc: { refundAttempts: 1 },
        },
        { new: true },
      )
      .exec();
  }
}
