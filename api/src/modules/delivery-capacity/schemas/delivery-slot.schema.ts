import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';
import { tenantScoped } from 'src/common/tenant-scope.plugin';
import { DELIVERY_WINDOWS, DeliveryWindow } from '../delivery-windows';

export type DeliverySlotDocument = HydratedDocument<DeliverySlot>;

/**
 * Slot materializado de uma data/janela/zona. Existe para ter uma linha em que
 * o compare-and-swap acontece: capacidade só é respeitada de verdade quando
 * duas reservas simultâneas disputam o MESMO documento.
 *
 * A linha nasce da regra vigente; mudar a regra depois não reescreve slots já
 * materializados — a capacidade combinada com quem já comprou é a que vale.
 */
@Schema({ collection: 'deliveryslots', timestamps: true, toJSON: baseToJSON })
export class DeliverySlot {
  @Prop({ required: true })
  date: string;

  @Prop({ required: true, enum: DELIVERY_WINDOWS })
  window: DeliveryWindow;

  /** Null = capacidade compartilhada por todas as zonas. */
  @Prop({ type: Types.ObjectId, ref: 'DeliveryZone', default: null })
  zoneId: Types.ObjectId | null;

  @Prop({ required: true, min: 0 })
  capacity: number;

  @Prop({ required: true, default: 0, min: 0 })
  reserved: number;

  @Prop({ required: true, default: 0, min: 0 })
  version: number;
}

export const DeliverySlotSchema = SchemaFactory.createForClass(DeliverySlot);
tenantScoped(DeliverySlotSchema, { indexTenantId: false });

DeliverySlotSchema.index(
  { tenantId: 1, date: 1, window: 1, zoneId: 1 },
  { unique: true, name: 'tenantId_1_date_1_window_1_zoneId_1' },
);
DeliverySlotSchema.index({ tenantId: 1, date: 1 });
