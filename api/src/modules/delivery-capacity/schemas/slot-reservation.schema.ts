import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';
import { tenantScoped } from 'src/common/tenant-scope.plugin';
import { DELIVERY_WINDOWS, DeliveryWindow } from '../delivery-windows';

export const SLOT_RESERVATION_STATES = ['held', 'released'] as const;
export type SlotReservationState = (typeof SLOT_RESERVATION_STATES)[number];

export type SlotReservationDocument = HydratedDocument<SlotReservation>;

/**
 * Vaga de entrega tomada por um pedido. Diferente da reserva de estoque, esta
 * não expira: quem comprou tem a vaga até o pedido ser cancelado. Devolver a
 * vaga de um pedido vivo seria prometer duas entregas para o mesmo horário.
 */
@Schema({
  collection: 'slotreservations',
  timestamps: true,
  toJSON: baseToJSON,
})
export class SlotReservation {
  @Prop({ type: Types.ObjectId, ref: 'DeliverySlot', required: true })
  slotId: Types.ObjectId;

  @Prop({ required: true })
  orderId: string;

  @Prop({ required: true })
  date: string;

  @Prop({ required: true, enum: DELIVERY_WINDOWS })
  window: DeliveryWindow;

  @Prop({ type: Types.ObjectId, ref: 'DeliveryZone', default: null })
  zoneId: Types.ObjectId | null;

  @Prop({ required: true, enum: SLOT_RESERVATION_STATES, default: 'held' })
  state: SlotReservationState;

  /** Chave do comando: replay do checkout não toma duas vagas. */
  @Prop({ required: true })
  idempotencyKey: string;

  @Prop({ type: Date, default: null })
  releasedAt: Date | null;
}

export const SlotReservationSchema =
  SchemaFactory.createForClass(SlotReservation);
tenantScoped(SlotReservationSchema, { indexTenantId: false });

SlotReservationSchema.index(
  { tenantId: 1, idempotencyKey: 1 },
  { unique: true, name: 'tenantId_1_idempotencyKey_1' },
);
SlotReservationSchema.index({ tenantId: 1, orderId: 1 });
SlotReservationSchema.index({ tenantId: 1, slotId: 1, state: 1 });
