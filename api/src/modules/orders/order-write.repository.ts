import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, FilterQuery, Model } from 'mongoose';
import {
  Order,
  OrderDocument,
  OrderStatus,
  PaymentReconciliationIssue,
  PaymentStatus,
} from './schemas/order.schema';

/** Criação e transições atômicas gerais do agregado pedido. */
@Injectable()
export class OrderWriteRepository {
  constructor(
    @InjectModel(Order.name) private readonly model: Model<OrderDocument>,
  ) {}

  async create(data: Partial<Order>, session?: ClientSession): Promise<OrderDocument> {
    const [order] = await this.model.create([data], { session });
    return order;
  }

  async markRecoverySent(id: string): Promise<void> {
    await this.model
      .updateOne({ _id: id }, { $set: { recoveryEmailSentAt: new Date() } })
      .exec();
  }

  transitionStatus(
    id: string,
    from: OrderStatus[],
    status: OrderStatus,
    session?: ClientSession,
  ): Promise<OrderDocument | null> {
    const filter: FilterQuery<OrderDocument> = { _id: id, status: { $in: from } };
    if (status !== 'cancelado') {
      filter.$or = [
        { refundStatus: 'not_required' },
        { refundStatus: { $exists: false } },
      ];
    }
    return this.model
      .findOneAndUpdate(filter, { $set: { status } }, { new: false, session })
      .exec();
  }

  transitionPaymentStatus(
    id: string,
    from: PaymentStatus[],
    paymentStatus: PaymentStatus,
    gatewayPaymentId: string,
    session?: ClientSession,
  ): Promise<OrderDocument | null> {
    return this.model
      .findOneAndUpdate(
        {
          _id: id,
          $or: [
            { paymentStatus: { $in: from } },
            ...(from.includes('pending')
              ? [{ paymentStatus: { $exists: false } }]
              : []),
          ],
        },
        { $set: { paymentStatus, gatewayPaymentId } },
        { new: false, session },
      )
      .exec();
  }

  markPaymentReconciliationIssue(
    id: string,
    issue: PaymentReconciliationIssue,
    session?: ClientSession,
  ): Promise<OrderDocument | null> {
    return this.model
      .findByIdAndUpdate(
        id,
        { $set: { paymentReconciliationIssue: issue } },
        { new: true, session },
      )
      .exec();
  }
}
