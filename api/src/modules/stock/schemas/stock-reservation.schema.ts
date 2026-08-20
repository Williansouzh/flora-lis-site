import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';
import { tenantScoped } from 'src/common/tenant-scope.plugin';

/** Quem segura o estoque: a venda, a bancada ou um hold manual do suporte. */
export const RESERVATION_OWNER_TYPES = ['order', 'assembly', 'manual'] as const;
export type ReservationOwnerType = (typeof RESERVATION_OWNER_TYPES)[number];

/**
 * `held` segura saldo; `committed` virou saída de verdade; `released` e
 * `expired` devolveram o saldo. Os três últimos são terminais.
 */
export const RESERVATION_STATES = [
  'held',
  'committed',
  'released',
  'expired',
] as const;
export type ReservationState = (typeof RESERVATION_STATES)[number];

export type StockReservationDocument = HydratedDocument<StockReservation>;

/**
 * Reserva de estoque (D-013). Existe para que o intervalo entre "o pedido foi
 * feito" e "a saída foi registrada no ledger" não seja um buraco em que o
 * mesmo item pode ser vendido duas vezes: enquanto ela está `held`, o saldo
 * disponível já desconta a quantidade, mesmo com o `onHand` intacto.
 *
 * Toda reserva tem prazo. Reserva sem expiração vira estoque preso por um
 * fluxo que morreu no meio — e ninguém descobre até faltar flor na bancada.
 */
@Schema({
  collection: 'stockreservations',
  timestamps: true,
  toJSON: baseToJSON,
})
export class StockReservation {
  @Prop({ type: Types.ObjectId, ref: 'InventoryItem', required: true })
  inventoryItemId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'StockLocation', required: true })
  locationId: Types.ObjectId;

  @Prop({ required: true, enum: RESERVATION_OWNER_TYPES })
  ownerType: ReservationOwnerType;

  /** Pedido, job ou identificação do hold manual. */
  @Prop({ required: true })
  ownerId: string;

  /** Produto de origem, quando a reserva veio de uma venda do catálogo. */
  @Prop({ type: Types.ObjectId, ref: 'Product', default: null })
  productId: Types.ObjectId | null;

  @Prop({ required: true, min: 1 })
  quantity: number;

  @Prop({ required: true, enum: RESERVATION_STATES, default: 'held' })
  state: ReservationState;

  /** Chave do comando: o mesmo pedido não reserva duas vezes no replay. */
  @Prop({ required: true })
  idempotencyKey: string;

  @Prop({ type: Date, required: true })
  expiresAt: Date;

  @Prop({ type: Date, default: null })
  settledAt: Date | null;

  @Prop({ default: '', maxlength: 200 })
  reason: string;
}

export const StockReservationSchema =
  SchemaFactory.createForClass(StockReservation);
tenantScoped(StockReservationSchema, { indexTenantId: false });

StockReservationSchema.index(
  { tenantId: 1, idempotencyKey: 1 },
  { unique: true, name: 'tenantId_1_idempotencyKey_1' },
);
StockReservationSchema.index({ tenantId: 1, ownerType: 1, ownerId: 1 });
StockReservationSchema.index({ tenantId: 1, state: 1, expiresAt: 1 });
StockReservationSchema.index({
  tenantId: 1,
  inventoryItemId: 1,
  locationId: 1,
  state: 1,
});
