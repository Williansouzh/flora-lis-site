import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import {
  type Counters,
  type OperationalMetric,
} from './operational-metrics.taxonomy';
import {
  OperationalDaily,
  OperationalDailyDocument,
} from './schemas/operational-daily.schema';
import {
  ProjectionCursor,
  ProjectionCursorDocument,
} from './schemas/projection-cursor.schema';

@Injectable()
export class AnalyticsRepository {
  constructor(
    @InjectModel(OperationalDaily.name)
    private readonly daily: Model<OperationalDailyDocument>,
    @InjectModel(ProjectionCursor.name)
    private readonly cursors: Model<ProjectionCursorDocument>,
  ) {}

  /**
   * Reserva o evento. `false` significa "já projetado" — a reentrega da
   * outbox não soma de novo.
   */
  async claimEvent(eventId: string, eventType: string): Promise<boolean> {
    try {
      await this.cursors.create([{ eventId, eventType }]);
      return true;
    } catch (err) {
      if ((err as { code?: number }).code === 11000) return false;
      throw err;
    }
  }

  /** Soma os contadores no bucket do dia (upsert atômico). */
  async increment(
    date: string,
    metric: OperationalMetric,
    dimension: string,
    counters: Counters,
  ): Promise<void> {
    const inc = Object.fromEntries(
      Object.entries(counters).map(([name, value]) => [
        `counters.${name}`,
        value,
      ]),
    );
    if (Object.keys(inc).length === 0) return;
    await this.daily
      .updateOne({ date, metric, dimension }, { $inc: inc }, { upsert: true })
      .exec();
  }

  /** Substitui um dia inteiro — usado pela reconstrução. */
  async replaceDay(
    date: string,
    metric: OperationalMetric,
    buckets: Map<string, Counters>,
  ): Promise<void> {
    await this.daily.deleteMany({ date, metric }).exec();
    const docs = [...buckets.entries()]
      .filter(([, counters]) => Object.keys(counters).length > 0)
      .map(([dimension, counters]) => ({ date, metric, dimension, counters }));
    if (docs.length > 0) await this.daily.insertMany(docs);
  }

  series(
    metric: OperationalMetric,
    fromDate: string,
    toDate: string,
  ): Promise<OperationalDailyDocument[]> {
    return this.daily
      .find({ metric, date: { $gte: fromDate, $lte: toDate } })
      .sort({ date: 1, dimension: 1 })
      .limit(1000)
      .exec();
  }
}
