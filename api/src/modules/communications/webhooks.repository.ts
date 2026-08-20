import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { FilterQuery, Model, Types } from 'mongoose';
import {
  WebhookSubscription,
  WebhookSubscriptionDocument,
} from './schemas/webhook-subscription.schema';
import {
  WebhookDelivery,
  WebhookDeliveryDocument,
  WebhookDeliveryState,
} from './schemas/webhook-delivery.schema';

const LEASE_MS = 2 * 60_000;

@Injectable()
export class WebhooksRepository {
  constructor(
    @InjectModel(WebhookSubscription.name)
    private readonly subscriptions: Model<WebhookSubscriptionDocument>,
    @InjectModel(WebhookDelivery.name)
    private readonly deliveries: Model<WebhookDeliveryDocument>,
  ) {}

  /** Assinaturas ativas que pediram este evento. */
  activeFor(eventType: string): Promise<WebhookSubscriptionDocument[]> {
    return this.subscriptions
      .find({ active: true, events: eventType })
      .limit(20)
      .exec();
  }

  findSubscription(id: Types.ObjectId | string) {
    return this.subscriptions.findById(id).exec();
  }

  listSubscriptions() {
    return this.subscriptions.find().sort({ createdAt: 1 }).limit(20).exec();
  }

  /** Espelha a configuração de integração da loja em uma assinatura. */
  async upsertSubscription(input: {
    url: string;
    events: string[];
    active: boolean;
    secretEncrypted?: string;
  }): Promise<WebhookSubscriptionDocument | null> {
    if (!input.url) return null;
    const set: Record<string, unknown> = {
      events: input.events,
      active: input.active,
    };
    if (input.secretEncrypted) set.secretEncrypted = input.secretEncrypted;
    if (!input.active) set.state = 'disabled';
    return this.subscriptions
      .findOneAndUpdate(
        { url: input.url },
        {
          $set: set,
          $setOnInsert: {
            secretEncrypted: input.secretEncrypted ?? '',
            consecutiveFailures: 0,
          },
        },
        { new: true, upsert: true },
      )
      .exec();
  }

  async subscriptionOutcome(
    id: Types.ObjectId | string,
    outcome: { ok: boolean; error?: string },
  ): Promise<void> {
    if (outcome.ok) {
      await this.subscriptions
        .updateOne(
          { _id: id },
          {
            $set: {
              lastDeliveryAt: new Date(),
              lastDeliveryError: '',
              consecutiveFailures: 0,
              state: 'healthy',
            },
          },
        )
        .exec();
      return;
    }
    await this.subscriptions
      .updateOne(
        { _id: id },
        {
          $set: { lastDeliveryError: (outcome.error ?? '').slice(0, 300) },
          $inc: { consecutiveFailures: 1 },
        },
      )
      .exec();
  }

  /** Marca a assinatura como instável, sem desativá-la por conta própria. */
  markFailing(id: Types.ObjectId | string): Promise<unknown> {
    return this.subscriptions
      .updateOne({ _id: id, active: true }, { $set: { state: 'failing' } })
      .exec();
  }

  async ensureDelivery(input: {
    subscriptionId: Types.ObjectId | string;
    eventType: string;
    eventId: string;
    payload: Record<string, unknown>;
  }): Promise<{ delivery: WebhookDeliveryDocument; created: boolean }> {
    const existing = await this.deliveries
      .findOne({ subscriptionId: input.subscriptionId, eventId: input.eventId })
      .exec();
    if (existing) return { delivery: existing, created: false };
    try {
      const [created] = await this.deliveries.create([input]);
      return { delivery: created, created: true };
    } catch (err) {
      if ((err as { code?: number }).code !== 11000) throw err;
      const raced = await this.deliveries
        .findOne({
          subscriptionId: input.subscriptionId,
          eventId: input.eventId,
        })
        .exec();
      if (!raced) throw err;
      return { delivery: raced, created: false };
    }
  }

  claimDelivery(id: string): Promise<WebhookDeliveryDocument | null> {
    const now = new Date();
    return this.deliveries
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

  async dueDeliveryIds(limit: number): Promise<string[]> {
    const now = new Date();
    const due = await this.deliveries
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

  markDeliveryDelivered(id: string, statusCode: number): Promise<unknown> {
    return this.deliveries
      .updateOne(
        { _id: id },
        {
          $set: {
            state: 'delivered',
            statusCode,
            deliveredAt: new Date(),
            leaseUntil: null,
            lastError: '',
          },
        },
      )
      .exec();
  }

  markDeliveryFailed(
    id: string,
    state: Extract<WebhookDeliveryState, 'failed' | 'dead'>,
    lastError: string,
    nextAttemptAt: Date,
    statusCode: number | null,
  ): Promise<unknown> {
    return this.deliveries
      .updateOne(
        { _id: id },
        {
          $set: {
            state,
            lastError: lastError.slice(0, 300),
            nextAttemptAt,
            statusCode,
            leaseUntil: null,
          },
        },
      )
      .exec();
  }

  listDeliveries(filter: {
    state?: WebhookDeliveryState;
    eventType?: string;
    limit: number;
  }) {
    const query: FilterQuery<WebhookDeliveryDocument> = {};
    if (filter.state) query.state = filter.state;
    if (filter.eventType) query.eventType = filter.eventType;
    return this.deliveries
      .find(query)
      .sort({ createdAt: -1 })
      .limit(filter.limit)
      .exec();
  }

  findDelivery(id: string) {
    return this.deliveries.findById(id).exec();
  }
}
