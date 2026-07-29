import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Order, OrderDocument } from '../orders/schemas/order.schema';
import {
  FunnelDaily,
  FunnelDailyDocument,
  FunnelEvent,
} from './schemas/funnel-daily.schema';

export interface FunnelStage {
  key: FunnelEvent | 'purchase';
  label: string;
  count: number;
}

export interface FunnelSummary {
  days: number;
  stages: FunnelStage[];
  /** Conversão ponta-a-ponta (pedidos / visitas a produto), 0–1. */
  conversion: number;
  /** Receita dos pedidos no período (centavos, exclui cancelados). */
  gmv: number;
}

const STAGE_LABELS: Record<FunnelEvent | 'purchase', string> = {
  view_product: 'Visitas a produto',
  add_to_cart: 'Adições ao carrinho',
  begin_checkout: 'Checkouts iniciados',
  purchase: 'Pedidos criados',
};

/** Dia local (America/Sao_Paulo) em YYYY-MM-DD — casa com os buckets diários. */
function spDate(at: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
  }).format(at);
}

/**
 * Funil de aquisição→conversão. Os 3 eventos client-side (ver produto, carrinho,
 * checkout) são contados aqui em agregados diários; o estágio final (pedido
 * criado) vem da coleção de pedidos — a fonte de verdade do GMV. Tenant-safe: o
 * plugin escopa tudo por loja; nada identifica um comprador.
 */
@Injectable()
export class FunnelService {
  constructor(
    @InjectModel(FunnelDaily.name)
    private readonly funnel: Model<FunnelDailyDocument>,
    @InjectModel(Order.name) private readonly orders: Model<OrderDocument>,
  ) {}

  /** Incrementa o contador do dia para um evento (upsert atômico). */
  async record(event: FunnelEvent): Promise<void> {
    await this.funnel
      .findOneAndUpdate(
        { date: spDate(new Date()), event },
        { $inc: { count: 1 } },
        { upsert: true },
      )
      .exec();
  }

  async summary(days: number): Promise<FunnelSummary> {
    const since = new Date(Date.now() - (days - 1) * 24 * 60 * 60 * 1000);
    const sinceDate = spDate(since);

    const [eventRows, orderRows] = await Promise.all([
      this.funnel.aggregate<{ _id: FunnelEvent; count: number }>([
        { $match: { date: { $gte: sinceDate } } },
        { $group: { _id: '$event', count: { $sum: '$count' } } },
      ]),
      this.orders.aggregate<{ _id: null; orders: number; gmv: number }>([
        { $match: { createdAt: { $gte: since }, status: { $ne: 'cancelado' } } },
        { $group: { _id: null, orders: { $sum: 1 }, gmv: { $sum: '$total' } } },
      ]),
    ]);

    const counts = new Map(eventRows.map((row) => [row._id, row.count]));
    const purchases = orderRows[0]?.orders ?? 0;
    const views = counts.get('view_product') ?? 0;

    const stages: FunnelStage[] = [
      { key: 'view_product', label: STAGE_LABELS.view_product, count: views },
      {
        key: 'add_to_cart',
        label: STAGE_LABELS.add_to_cart,
        count: counts.get('add_to_cart') ?? 0,
      },
      {
        key: 'begin_checkout',
        label: STAGE_LABELS.begin_checkout,
        count: counts.get('begin_checkout') ?? 0,
      },
      { key: 'purchase', label: STAGE_LABELS.purchase, count: purchases },
    ];

    return {
      days,
      stages,
      conversion: views > 0 ? purchases / views : 0,
      gmv: orderRows[0]?.gmv ?? 0,
    };
  }
}
