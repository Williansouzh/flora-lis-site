import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';
import { tenantScoped } from 'src/common/tenant-scope.plugin';

/** Eventos de funil client-side (ver docs/METRICS_TAXONOMY.md). */
export const FUNNEL_EVENTS = [
  'view_product',
  'add_to_cart',
  'begin_checkout',
] as const;
export type FunnelEvent = (typeof FUNNEL_EVENTS)[number];

export type FunnelDailyDocument = HydratedDocument<FunnelDaily>;

/**
 * Contador diário por evento de funil, POR loja. Guardamos AGREGADO (um doc por
 * tenant+dia+evento, incrementado), nunca o evento individual — sem PII, sem
 * cardinalidade de sessão, coerente com a regra "tendência, não rastreamento de
 * indivíduo" da taxonomia. O escopo de tenant é garantido pelo plugin.
 */
@Schema({ collection: 'funneldaily', timestamps: true, toJSON: baseToJSON })
export class FunnelDaily {
  /** Dia local (America/Sao_Paulo) no formato YYYY-MM-DD. */
  @Prop({ required: true, index: true })
  date: string;

  @Prop({ required: true, enum: FUNNEL_EVENTS })
  event: FunnelEvent;

  @Prop({ required: true, min: 0, default: 0 })
  count: number;
}

export const FunnelDailySchema = SchemaFactory.createForClass(FunnelDaily);
tenantScoped(FunnelDailySchema);
// Um contador por loja+dia+evento — a chave do upsert atômico ($inc).
FunnelDailySchema.index({ tenantId: 1, date: 1, event: 1 }, { unique: true });
