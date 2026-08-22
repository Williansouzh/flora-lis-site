import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Cron } from '@nestjs/schedule';
import { Model } from 'mongoose';
import { CronLockService } from 'src/common/scheduling/cron-lock.service';
import { runWithTenant, tenantStoreOf } from 'src/common/tenant-context';
import { TenantsService } from '../tenants/tenants.service';
import { Order, OrderDocument } from '../orders/schemas/order.schema';
import {
  WasteRecord,
  WasteRecordDocument,
} from '../production/schemas/waste-record.schema';
import {
  MaterialConsumption,
  MaterialConsumptionDocument,
} from '../production/schemas/material-consumption.schema';
import {
  AssemblyJob,
  AssemblyJobDocument,
} from '../production/schemas/assembly-job.schema';
import {
  DeliveryPromise,
  DeliveryPromiseDocument,
} from '../delivery-capacity/schemas/delivery-promise.schema';
import {
  Fulfillment,
  FulfillmentDocument,
} from '../fulfillment/schemas/fulfillment.schema';
import {
  StateTransition,
  StateTransitionDocument,
} from '../state-transitions/schemas/state-transition.schema';
import { AnalyticsRepository } from './analytics.repository';
import { recentStoreDates, storeDayRange } from 'src/common/store-time';
import {
  type Counters,
  type OperationalMetric,
  sanitizeCounters,
  storeDate,
} from './operational-metrics.taxonomy';

interface DomainEvent {
  type: string;
  deduplicationKey: string;
  payload: Record<string, unknown>;
  occurredAt?: Date;
}

interface Increment {
  metric: OperationalMetric;
  dimension: string;
  counters: Counters;
  at?: Date;
}

/** Dias reconstruídos toda madrugada — janela em que um pedido ainda muda. */
const HEALING_DAYS = 3;

/**
 * Projections operacionais (D-025).
 *
 * Duas entradas para os mesmos números: o consumo incremental dos eventos,
 * que mantém o dia corrente vivo, e a **reconstrução**, que recalcula um
 * intervalo a partir dos fatos datados. As fórmulas são as mesmas nos dois
 * caminhos — duas definições da mesma métrica é como um painel passa a
 * discordar de si mesmo.
 */
@Injectable()
export class AnalyticsProjectionService {
  private readonly logger = new Logger(AnalyticsProjectionService.name);

  constructor(
    private readonly repo: AnalyticsRepository,
    private readonly tenants: TenantsService,
    private readonly cronLock: CronLockService,
    @InjectModel(Order.name) private readonly orders: Model<OrderDocument>,
    @InjectModel(WasteRecord.name)
    private readonly wastes: Model<WasteRecordDocument>,
    @InjectModel(MaterialConsumption.name)
    private readonly consumptions: Model<MaterialConsumptionDocument>,
    @InjectModel(DeliveryPromise.name)
    private readonly promises: Model<DeliveryPromiseDocument>,
    @InjectModel(Fulfillment.name)
    private readonly fulfillments: Model<FulfillmentDocument>,
    @InjectModel(AssemblyJob.name)
    private readonly jobs: Model<AssemblyJobDocument>,
    @InjectModel(StateTransition.name)
    private readonly transitions: Model<StateTransitionDocument>,
  ) {}

  /**
   * Projeta um evento uma única vez. O cursor é gravado **antes** de somar:
   * perder um contador a reconstrução conserta; contar duas vezes ninguém
   * percebe.
   */
  async consume(event: DomainEvent): Promise<void> {
    const increments = this.incrementsFor(event);
    if (increments.length === 0) return;
    const first = await this.repo.claimEvent(
      event.deduplicationKey,
      event.type,
    );
    if (!first) return;

    for (const increment of increments) {
      const counters = sanitizeCounters(increment.metric, increment.counters);
      // Contador vazio não vira bucket: entrega sem promessa não inventa
      // pontualidade, e um dia sem fato não ganha documento.
      if (Object.keys(counters).length === 0) continue;
      await this.repo.increment(
        storeDate(increment.at ?? event.occurredAt ?? new Date()),
        increment.metric,
        increment.dimension,
        counters,
      );
    }
  }

  /** Série diária de uma métrica, com os totais do período. */
  async series(metric: OperationalMetric, days: number) {
    const toDate = storeDate(new Date());
    const fromDate = storeDate(
      new Date(Date.now() - (days - 1) * 24 * 60 * 60 * 1000),
    );
    const rows = await this.repo.series(metric, fromDate, toDate);
    const totals: Counters = {};
    for (const row of rows) {
      for (const [name, value] of Object.entries(row.counters ?? {})) {
        totals[name] = (totals[name] ?? 0) + Number(value ?? 0);
      }
    }
    return {
      metric,
      days,
      from: fromDate,
      to: toDate,
      totals,
      series: rows.map((row) => ({
        date: row.date,
        dimension: row.dimension,
        counters: row.counters,
      })),
    };
  }

  /**
   * Recalcula os últimos `days` dias da loja atual a partir dos fatos.
   *
   * É a resposta para "o número está errado": em vez de corrigir contador,
   * refaz o dia. Também é o que reconcilia o que o incremental aproxima —
   * um pedido cancelado depois some da receita daquele dia.
   */
  async rebuild(days: number): Promise<{ days: number; metrics: number }> {
    const dates = lastDates(days);
    for (const date of dates) {
      await this.rebuildDay(date, dayRange(date));
    }
    return { days: dates.length, metrics: 5 };
  }

  /** Reconstrução noturna dos últimos dias, loja a loja. */
  @Cron('30 4 * * *')
  async healRecentDays(): Promise<void> {
    await this.cronLock.run('analytics-heal', 30 * 60_000, async () => {
      const tenants = await this.tenants.listActive();
      for (const tenant of tenants) {
        await runWithTenant(tenantStoreOf(tenant), () =>
          this.rebuild(HEALING_DAYS),
        ).catch((err: unknown) => {
          const message = err instanceof Error ? err.message : 'erro';
          this.logger.error(`Analytics da loja ${tenant.slug}: ${message}`);
        });
      }
    });
  }

  // ——— Consumo incremental ———

  private incrementsFor(event: DomainEvent): Increment[] {
    const payload = event.payload ?? {};
    const number = (value: unknown) =>
      typeof value === 'number' && Number.isFinite(value) ? value : 0;
    const text = (value: unknown) =>
      typeof value === 'string' && value ? value : '';

    switch (event.type) {
      case 'delivery.promise.quoted':
        return [
          {
            metric: 'promise',
            dimension: text(payload.method),
            counters: { quoted: 1 },
          },
        ];
      case 'delivery.promise.accepted':
        return [
          {
            metric: 'promise',
            dimension: text(payload.method),
            counters: { accepted: 1 },
          },
        ];
      case 'delivery.promise.expired':
        return [
          {
            metric: 'promise',
            dimension: text(payload.method),
            counters: { expired: 1 },
          },
        ];
      case 'waste.recorded':
        return [
          {
            metric: 'waste',
            dimension: text(payload.reason) || 'outro',
            counters: {
              records: 1,
              quantity: number(payload.quantity),
              costCents: number(payload.totalCost),
            },
          },
          {
            metric: 'margin',
            dimension: '',
            counters: { wasteCostCents: number(payload.totalCost) },
          },
        ];
      case 'material.consumed':
        return [
          {
            metric: 'margin',
            dimension: '',
            counters: { materialCostCents: number(payload.totalCost) },
          },
        ];
      case 'order.placed':
        return [
          {
            metric: 'margin',
            dimension: '',
            counters: { orders: 1, revenueCents: number(payload.total) },
          },
        ];
      case 'assembly.planned':
      case 'assembly.allocated':
      case 'assembly.started':
      case 'assembly.ready':
      case 'assembly.blocked':
      case 'assembly.cancelled':
        return [
          {
            metric: 'assembly',
            dimension: '',
            counters: { [event.type.replace('assembly.', '')]: 1 },
          },
        ];
      case 'fulfillment.scheduled':
        return [
          { metric: 'delivery', dimension: '', counters: { scheduled: 1 } },
        ];
      case 'fulfillment.dispatched':
        return [
          { metric: 'delivery', dimension: '', counters: { dispatched: 1 } },
        ];
      case 'fulfillment.failed':
        return [{ metric: 'delivery', dimension: '', counters: { failed: 1 } }];
      case 'fulfillment.delivered':
        return [
          { metric: 'delivery', dimension: '', counters: { delivered: 1 } },
          {
            metric: 'promise',
            dimension: text(payload.method),
            counters: onTimeCounters(
              payload.deliveredAt,
              payload.scheduledFor,
            ),
          },
        ];
      default:
        return [];
    }
  }

  // ——— Reconstrução a partir dos fatos ———

  private async rebuildDay(
    date: string,
    range: { start: Date; end: Date },
  ): Promise<void> {
    await Promise.all([
      this.rebuildPromise(date, range),
      this.rebuildWaste(date, range),
      this.rebuildMargin(date, range),
      this.rebuildAssembly(date, range),
      this.rebuildDelivery(date, range),
    ]);
  }

  private async rebuildPromise(
    date: string,
    range: { start: Date; end: Date },
  ): Promise<void> {
    const buckets = new Map<string, Counters>();
    const bump = (dimension: string, name: string, value = 1) => {
      const counters = buckets.get(dimension) ?? {};
      counters[name] = (counters[name] ?? 0) + value;
      buckets.set(dimension, counters);
    };

    const quoted = await this.promises
      .find({ createdAt: { $gte: range.start, $lt: range.end } })
      .select('method')
      .lean()
      .exec();
    for (const promise of quoted) bump(String(promise.method ?? ''), 'quoted');

    /*
     * Aceitar e expirar não têm carimbo próprio, mas a promessa muda de
     * estado UMA vez e nunca mais é tocada: `updatedAt` é o momento da
     * decisão.
     */
    const decided = await this.promises
      .find({
        state: { $in: ['accepted', 'expired'] },
        updatedAt: { $gte: range.start, $lt: range.end },
      })
      .select('method state')
      .lean()
      .exec();
    for (const promise of decided) {
      bump(String(promise.method ?? ''), String(promise.state));
    }

    const delivered = await this.fulfillments
      .find({ deliveredAt: { $gte: range.start, $lt: range.end } })
      .select('method scheduledFor deliveredAt')
      .lean()
      .exec();
    for (const fulfillment of delivered) {
      const counters = onTimeCounters(
        fulfillment.deliveredAt,
        fulfillment.scheduledFor,
      );
      for (const [name, value] of Object.entries(counters)) {
        bump(String(fulfillment.method ?? ''), name, value);
      }
    }

    await this.repo.replaceDay(date, 'promise', buckets);
  }

  private async rebuildWaste(
    date: string,
    range: { start: Date; end: Date },
  ): Promise<void> {
    const rows = await this.wastes.aggregate<{
      _id: string;
      records: number;
      quantity: number;
      costCents: number;
    }>([
      { $match: { createdAt: { $gte: range.start, $lt: range.end } } },
      {
        $group: {
          _id: '$reason',
          records: { $sum: 1 },
          quantity: { $sum: '$quantity' },
          costCents: { $sum: '$totalCost' },
        },
      },
    ]);
    const buckets = new Map<string, Counters>(
      rows.map((row) => [
        row._id ?? 'outro',
        {
          records: row.records,
          quantity: row.quantity,
          costCents: row.costCents,
        },
      ]),
    );
    await this.repo.replaceDay(date, 'waste', buckets);
  }

  private async rebuildMargin(
    date: string,
    range: { start: Date; end: Date },
  ): Promise<void> {
    const [sales, material, waste] = await Promise.all([
      this.orders.aggregate<{ orders: number; revenueCents: number }>([
        {
          $match: {
            createdAt: { $gte: range.start, $lt: range.end },
            status: { $ne: 'cancelado' },
          },
        },
        {
          $group: {
            _id: null,
            orders: { $sum: 1 },
            revenueCents: { $sum: '$total' },
          },
        },
      ]),
      this.consumptions.aggregate<{ cost: number }>([
        { $match: { createdAt: { $gte: range.start, $lt: range.end } } },
        { $group: { _id: null, cost: { $sum: '$totalCost' } } },
      ]),
      this.wastes.aggregate<{ cost: number }>([
        { $match: { createdAt: { $gte: range.start, $lt: range.end } } },
        { $group: { _id: null, cost: { $sum: '$totalCost' } } },
      ]),
    ]);

    const counters: Counters = {
      orders: sales[0]?.orders ?? 0,
      revenueCents: sales[0]?.revenueCents ?? 0,
      materialCostCents: material[0]?.cost ?? 0,
      wasteCostCents: waste[0]?.cost ?? 0,
    };
    await this.repo.replaceDay(
      date,
      'margin',
      new Map([['', sanitizeCounters('margin', counters)]]),
    );
  }

  private async rebuildAssembly(
    date: string,
    range: { start: Date; end: Date },
  ): Promise<void> {
    const counters: Counters = {};
    // O job nasce planejado: a criação é o fato, não uma transição.
    counters.planned = await this.jobs
      .countDocuments({ createdAt: { $gte: range.start, $lt: range.end } })
      .exec();

    const rows = await this.transitions.aggregate<{
      _id: string;
      count: number;
    }>([
      {
        $match: {
          aggregateType: 'assembly-job',
          createdAt: { $gte: range.start, $lt: range.end },
        },
      },
      { $group: { _id: '$toState', count: { $sum: 1 } } },
    ]);
    for (const row of rows) {
      const name = row._id === 'assembling' ? 'started' : row._id;
      counters[name] = (counters[name] ?? 0) + row.count;
    }

    await this.repo.replaceDay(
      date,
      'assembly',
      new Map([['', sanitizeCounters('assembly', counters)]]),
    );
  }

  private async rebuildDelivery(
    date: string,
    range: { start: Date; end: Date },
  ): Promise<void> {
    const rows = await this.transitions.aggregate<{
      _id: string;
      count: number;
    }>([
      {
        $match: {
          aggregateType: 'fulfillment',
          createdAt: { $gte: range.start, $lt: range.end },
        },
      },
      { $group: { _id: '$toState', count: { $sum: 1 } } },
    ]);
    const counters: Counters = {};
    for (const row of rows) {
      const name = row._id === 'out_for_delivery' ? 'dispatched' : row._id;
      counters[name] = (counters[name] ?? 0) + row.count;
    }
    await this.repo.replaceDay(
      date,
      'delivery',
      new Map([['', sanitizeCounters('delivery', counters)]]),
    );
  }
}

/** Entregou dentro do dia prometido? Sem promessa, nada é contado. */
function onTimeCounters(deliveredAt: unknown, scheduledFor: unknown): Counters {
  const delivered = toDate(deliveredAt);
  const promised = toDate(scheduledFor);
  if (!delivered || !promised) return {};
  return storeDate(delivered) <= storeDate(promised)
    ? { onTime: 1 }
    : { late: 1 };
}

function toDate(value: unknown): Date | null {
  if (value instanceof Date) return value;
  if (typeof value === 'string') {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  return null;
}

/** Os últimos `days` dias locais da loja, do mais antigo para o mais novo. */
function lastDates(days: number): string[] {
  const safe = Math.min(Math.max(days, 1), 90);
  return recentStoreDates(safe);
}

/**
 * Intervalo UTC que corresponde ao dia local da loja.
 *
 * Antes assumia `-03:00` fixo, apoiado em "o Brasil não tem mais horário de
 * verão". A premissa é verdadeira para o Brasil e falsa para quase todo o
 * resto: numa loja em fuso com DST, o dia começava uma hora fora do lugar e os
 * pedidos da virada caíam no bucket errado. `storeDayRange` consulta o offset
 * real do dia em questão.
 */
const dayRange = (date: string): { start: Date; end: Date } =>
  storeDayRange(date);
