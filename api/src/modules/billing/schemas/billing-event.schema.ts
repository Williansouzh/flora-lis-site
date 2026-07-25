import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';
import { tenantScoped } from 'src/common/tenant-scope.plugin';

/** Tipos de evento de cobrança registrados no histórico da loja. */
export const BILLING_EVENT_TYPES = [
  'subscription_activated',
  'payment_recovered',
  'payment_failed',
  'subscription_canceled',
  'downgraded',
] as const;
export type BillingEventType = (typeof BILLING_EVENT_TYPES)[number];

export type BillingEventDocument = HydratedDocument<BillingEvent>;

/**
 * Linha do histórico de cobrança da loja (assinatura do SaaS). Um ledger
 * append-only dos eventos que já processamos (webhook, cancelamento, dunning) —
 * é o que a página Plano mostra como "histórico de pagamentos".
 */
@Schema({ collection: 'billingevents', timestamps: true, toJSON: baseToJSON })
export class BillingEvent {
  @Prop({ required: true, enum: BILLING_EVENT_TYPES })
  type: BillingEventType;

  /** Valor em centavos, quando o evento envolve dinheiro (ativação/cobrança). */
  @Prop({ type: Number, default: null })
  amountCents: number | null;

  createdAt: Date;
}

export const BillingEventSchema = SchemaFactory.createForClass(BillingEvent);
tenantScoped(BillingEventSchema);
BillingEventSchema.index({ tenantId: 1, createdAt: -1 });
