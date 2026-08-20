import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';
import { tenantScoped } from 'src/common/tenant-scope.plugin';

export const FULFILLMENT_METHODS = ['entrega', 'retirada'] as const;
export type FulfillmentMethod = (typeof FULFILLMENT_METHODS)[number];

/**
 * Eixo de execução (D-006), independente do estado comercial do pedido:
 * `unassigned → scheduled → out_for_delivery → delivered`, com `failed` e
 * `cancelled` como saídas. Retirada não passa por `out_for_delivery` — quem
 * retira vem até a loja.
 */
export const FULFILLMENT_STATES = [
  'unassigned',
  'scheduled',
  'out_for_delivery',
  'delivered',
  'failed',
  'cancelled',
] as const;
export type FulfillmentState = (typeof FULFILLMENT_STATES)[number];

/** Estados de origem aceitos para cada destino. */
export const FULFILLMENT_TRANSITIONS: Record<
  FulfillmentState,
  FulfillmentState[]
> = {
  unassigned: [],
  scheduled: ['unassigned', 'failed'],
  out_for_delivery: ['scheduled'],
  delivered: ['scheduled', 'out_for_delivery'],
  failed: ['scheduled', 'out_for_delivery'],
  cancelled: ['unassigned', 'scheduled', 'out_for_delivery', 'failed'],
};

/** Item do pedido coberto por este fulfillment (entrega parcial é possível). */
@Schema({ _id: false })
export class FulfillmentLine {
  @Prop({ required: true }) productId: string;
  @Prop({ required: true }) name: string;
  @Prop({ required: true, min: 1 }) quantity: number;
}
const FulfillmentLineSchema = SchemaFactory.createForClass(FulfillmentLine);

/** Promessa congelada que esta execução precisa cumprir. */
@Schema({ _id: false })
export class FulfillmentPromise {
  @Prop({ type: String, default: null }) date: string | null;
  @Prop({ type: String, default: null }) window: string | null;
  @Prop({ type: String, default: null }) zoneName: string | null;
  @Prop({ required: true, min: 0, default: 0 }) fee: number;
}
const FulfillmentPromiseSchema =
  SchemaFactory.createForClass(FulfillmentPromise);

export type FulfillmentDocument = HydratedDocument<Fulfillment>;

/**
 * Execução de um pedido. Existe separada do `Order` porque entregar é um
 * trabalho com vida própria: pode ser agendado, sair, falhar e voltar a ser
 * agendado sem que a venda mude de estado. Enquanto o pedido continuar sendo
 * a leitura oficial, os dois eixos andam sincronizados.
 */
@Schema({ collection: 'fulfillments', timestamps: true, toJSON: baseToJSON })
export class Fulfillment {
  @Prop({ type: Types.ObjectId, ref: 'Order', required: true })
  orderId: Types.ObjectId;

  @Prop({ required: true, enum: FULFILLMENT_METHODS })
  method: FulfillmentMethod;

  @Prop({ required: true, enum: FULFILLMENT_STATES, default: 'unassigned' })
  state: FulfillmentState;

  @Prop({ required: true, default: 0, min: 0 })
  version: number;

  @Prop({ type: [FulfillmentLineSchema], default: [] })
  lines: FulfillmentLine[];

  @Prop({ type: FulfillmentPromiseSchema, default: null })
  promise: FulfillmentPromise | null;

  @Prop({ type: Date, default: null }) scheduledFor: Date | null;
  @Prop({ type: Date, default: null }) dispatchedAt: Date | null;
  @Prop({ type: Date, default: null }) deliveredAt: Date | null;

  /** Motivo sanitizado da última falha de execução. */
  @Prop({ default: '', maxlength: 300 })
  failureReason: string;
}

export const FulfillmentSchema = SchemaFactory.createForClass(Fulfillment);
tenantScoped(FulfillmentSchema, { indexTenantId: false });

FulfillmentSchema.index(
  { tenantId: 1, orderId: 1 },
  { unique: true, name: 'tenantId_1_orderId_1' },
);
FulfillmentSchema.index({ tenantId: 1, state: 1, scheduledFor: 1 });
