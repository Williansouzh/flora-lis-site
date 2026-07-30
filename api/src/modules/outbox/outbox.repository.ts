import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, Model } from 'mongoose';
import {
  OutboxEvent,
  OutboxEventDocument,
  OutboxEventType,
} from './schemas/outbox-event.schema';

@Injectable()
export class OutboxRepository {
  constructor(
    @InjectModel(OutboxEvent.name)
    private readonly model: Model<OutboxEventDocument>,
  ) {}

  async enqueue(
    input: {
      type: OutboxEventType;
      aggregateId: string;
      deduplicationKey: string;
      payload?: Record<string, unknown>;
    },
    session?: ClientSession,
  ): Promise<OutboxEventDocument> {
    const [event] = await this.model.create(
      [
        {
          ...input,
          payload: input.payload ?? {},
          state: 'pending',
          attempts: 0,
          nextAttemptAt: new Date(),
        },
      ],
      { session },
    );
    return event;
  }

  async requeue(deduplicationKey: string): Promise<void> {
    await this.model.updateOne(
      { deduplicationKey },
      { $set: { state: 'failed', nextAttemptAt: new Date(), leaseUntil: null, lastError: '' } },
    ).exec();
  }
}
