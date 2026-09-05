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
    await upsertRace(() =>
      this.daily
        .updateOne({ date, metric, dimension }, { $inc: inc }, { upsert: true })
        .exec(),
    );
  }

  /**
   * Substitui um dia inteiro — usado pela reconstrução.
   *
   * Apagar tudo e inserir de novo abria uma janela: o consumo incremental
   * roda em paralelo e recria o bucket entre o delete e o insert, e o insert
   * batia no índice único (E11000). Aqui cada dimensão é sobrescrita por
   * upsert — o valor final é o da reconstrução, com ou sem corrida — e só as
   * dimensões que sumiram do dia são apagadas.
   */
  async replaceDay(
    date: string,
    metric: OperationalMetric,
    buckets: Map<string, Counters>,
  ): Promise<void> {
    const rebuilt = [...buckets.entries()].filter(
      ([, counters]) => Object.keys(counters).length > 0,
    );
    await this.daily
      .deleteMany({
        date,
        metric,
        dimension: { $nin: rebuilt.map(([dimension]) => dimension) },
      })
      .exec();
    for (const [dimension, counters] of rebuilt) {
      await upsertRace(() =>
        this.daily
          .updateOne(
            { date, metric, dimension },
            { $set: { counters } },
            { upsert: true },
          )
          .exec(),
      );
    }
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

/**
 * Dois upserts simultâneos na mesma chave ausente: o MongoDB deixa um inserir
 * e devolve E11000 ao outro. A segunda tentativa já encontra o documento e
 * atualiza — repetir uma vez é o remédio documentado.
 */
async function upsertRace(run: () => Promise<unknown>): Promise<void> {
  try {
    await run();
  } catch (err) {
    if ((err as { code?: number }).code !== 11000) throw err;
    await run();
  }
}
