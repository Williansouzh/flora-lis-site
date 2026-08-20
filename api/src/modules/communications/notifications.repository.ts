import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { FilterQuery, Model, Types } from 'mongoose';
import { Order, OrderDocument } from '../orders/schemas/order.schema';
import {
  Notification,
  NotificationDeliveryState,
  NotificationDocument,
} from './schemas/notification.schema';

export interface NotificationRecipient {
  customerName: string;
  customerEmail: string;
  total: number;
  status: string;
  accessToken: string;
  items: { name: string; quantity: number; unitPrice: number }[];
}

const LEASE_MS = 2 * 60_000;

@Injectable()
export class NotificationsRepository {
  constructor(
    @InjectModel(Notification.name)
    private readonly model: Model<NotificationDocument>,
    @InjectModel(Order.name)
    private readonly orders: Model<OrderDocument>,
  ) {}

  /** Cria a notificação uma vez por chave; reenvio devolve a existente. */
  async ensure(input: {
    eventType: string;
    aggregateId: Types.ObjectId;
    templateKey: string;
    templateVersion: number;
    subject: string;
    recipientMasked: string;
    context: Record<string, unknown>;
    idempotencyKey: string;
  }): Promise<{ notification: NotificationDocument; created: boolean }> {
    const existing = await this.model
      .findOne({ idempotencyKey: input.idempotencyKey })
      .exec();
    if (existing) return { notification: existing, created: false };
    try {
      const [created] = await this.model.create([input]);
      return { notification: created, created: true };
    } catch (err) {
      if ((err as { code?: number }).code !== 11000) throw err;
      const raced = await this.model
        .findOne({ idempotencyKey: input.idempotencyKey })
        .exec();
      if (!raced) throw err;
      return { notification: raced, created: false };
    }
  }

  /**
   * Toma o lease e conta a tentativa. Só uma réplica leva a notificação; as
   * demais recebem `null` e seguem para a próxima.
   */
  claim(id: string): Promise<NotificationDocument | null> {
    const now = new Date();
    return this.model
      .findOneAndUpdate(
        {
          _id: id,
          state: { $in: ['pending', 'failed'] },
          nextAttemptAt: { $lte: now },
          $or: [{ leaseUntil: null }, { leaseUntil: { $lte: now } }],
        },
        {
          $set: { leaseUntil: new Date(now.getTime() + LEASE_MS) },
          $inc: { attempts: 1 },
        },
        { new: true },
      )
      .exec();
  }

  async dueIds(limit: number): Promise<string[]> {
    const now = new Date();
    const due = await this.model
      .find({
        state: { $in: ['pending', 'failed'] },
        nextAttemptAt: { $lte: now },
        $or: [{ leaseUntil: null }, { leaseUntil: { $lte: now } }],
      })
      .sort({ nextAttemptAt: 1 })
      .limit(limit)
      .select('_id')
      .lean()
      .exec();
    return due.map((doc) => String(doc._id));
  }

  markDelivered(id: string): Promise<unknown> {
    return this.model
      .updateOne(
        { _id: id },
        {
          $set: {
            state: 'delivered',
            deliveredAt: new Date(),
            leaseUntil: null,
            lastError: '',
          },
        },
      )
      .exec();
  }

  markFailed(
    id: string,
    state: Extract<NotificationDeliveryState, 'failed' | 'dead'>,
    lastError: string,
    nextAttemptAt: Date,
  ): Promise<unknown> {
    return this.model
      .updateOne(
        { _id: id },
        { $set: { state, lastError, nextAttemptAt, leaseUntil: null } },
      )
      .exec();
  }

  list(filter: {
    state?: NotificationDeliveryState;
    aggregateId?: string;
    limit: number;
  }) {
    const query: FilterQuery<NotificationDocument> = {};
    if (filter.state) query.state = filter.state;
    if (filter.aggregateId) query.aggregateId = filter.aggregateId;
    return this.model
      .find(query)
      .sort({ createdAt: -1 })
      .limit(filter.limit)
      .exec();
  }

  findById(id: string): Promise<NotificationDocument | null> {
    return this.model.findById(id).exec();
  }

  /**
   * Destinatário e dados do pedido, lidos na hora do envio: a PII fica onde já
   * está (no pedido) em vez de ser copiada para a fila de mensagens.
   */
  async recipientOf(orderId: Types.ObjectId): Promise<NotificationRecipient | null> {
    const order = await this.orders
      .findById(orderId)
      .select('customerName customerEmail total status accessToken items')
      .lean()
      .exec();
    if (!order?.customerEmail) return null;
    return {
      customerName: order.customerName,
      customerEmail: order.customerEmail,
      total: order.total,
      status: order.status,
      accessToken: order.accessToken,
      items: (order.items ?? []).map((item) => ({
        name: item.name,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
      })),
    };
  }
}
