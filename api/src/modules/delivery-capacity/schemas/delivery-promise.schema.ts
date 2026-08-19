import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';
import { tenantScoped } from 'src/common/tenant-scope.plugin';
import { DELIVERY_WINDOWS, DeliveryWindow } from '../delivery-windows';

export const DELIVERY_PROMISE_METHODS = ['entrega', 'retirada'] as const;
export type DeliveryPromiseMethod =
  (typeof DELIVERY_PROMISE_METHODS)[number];

export const DELIVERY_PROMISE_STATES = [
  'quoted',
  'accepted',
  'expired',
] as const;
export type DeliveryPromiseState = (typeof DELIVERY_PROMISE_STATES)[number];

/**
 * Por que a promessa saiu como saiu. É o que permite explicar ao lojista uma
 * taxa ou uma recusa sem reconstruir o cálculo de cabeça.
 */
export const PROMISE_REASONS = [
  'zone_matched',
  'zone_default_fee',
  'pickup_no_fee',
  'capacity_unlimited',
  'capacity_limited',
  'capacity_full',
  'date_blocked',
  'window_closed',
] as const;
export type PromiseReason = (typeof PROMISE_REASONS)[number];

export type DeliveryPromiseDocument = HydratedDocument<DeliveryPromise>;

/**
 * Promessa de entrega cotada (D-016). Curta por definição: taxa de zona e
 * capacidade mudam, então uma cotação sem prazo de validade viraria uma
 * promessa que a loja não fez.
 *
 * O documento é descartável — expira por TTL. O que persiste é o snapshot
 * congelado no Order quando a promessa é aceita.
 */
@Schema({
  collection: 'deliverypromises',
  timestamps: true,
  toJSON: baseToJSON,
})
export class DeliveryPromise {
  @Prop({ required: true, default: 'delivery-promise/v1' })
  contractVersion: 'delivery-promise/v1';

  @Prop({ required: true, enum: DELIVERY_PROMISE_METHODS })
  method: DeliveryPromiseMethod;

  /** CEP consultado, só dígitos. Vazio na retirada. */
  @Prop({ default: '', maxlength: 8 })
  zipCode: string;

  @Prop({ type: Types.ObjectId, ref: 'DeliveryZone', default: null })
  zoneId: Types.ObjectId | null;

  @Prop({ default: '' })
  zoneName: string;

  /** Taxa cotada em centavos. */
  @Prop({ required: true, min: 0 })
  fee: number;

  @Prop({ required: true })
  date: string;

  @Prop({ type: String, enum: [...DELIVERY_WINDOWS, null], default: null })
  window: DeliveryWindow | null;

  /** A janela ainda aceitava pedido no momento da cotação. */
  @Prop({ required: true, default: true })
  available: boolean;

  @Prop({ type: [String], enum: PROMISE_REASONS, default: [] })
  reasons: PromiseReason[];

  @Prop({ required: true, enum: DELIVERY_PROMISE_STATES, default: 'quoted' })
  state: DeliveryPromiseState;

  @Prop({ type: String, default: null })
  acceptedOrderId: string | null;

  @Prop({ type: Date, required: true })
  expiresAt: Date;
}

export const DeliveryPromiseSchema =
  SchemaFactory.createForClass(DeliveryPromise);
tenantScoped(DeliveryPromiseSchema, { indexTenantId: false });

DeliveryPromiseSchema.index({ tenantId: 1, state: 1, createdAt: -1 });
/**
 * Retenção curta: cotação é descartável. Promessa aceita continua legível no
 * snapshot do pedido, que é onde ela vira compromisso.
 */
DeliveryPromiseSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 24 * 60 * 60 });
