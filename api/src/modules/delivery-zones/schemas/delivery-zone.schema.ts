import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';
import { tenantScoped } from 'src/common/tenant-scope.plugin';

export type DeliveryZoneDocument = HydratedDocument<DeliveryZone>;

/**
 * Zona de entrega por faixa de CEP. O frete do pedido é o da primeira zona
 * ativa que contém o CEP (menor taxa vence em sobreposição); sem zona
 * correspondente, vale a taxa padrão de Settings.deliveryFee.
 * CEPs armazenados como inteiros (ex.: "01310-100" → 1310100) para comparação
 * de faixa direta no banco.
 */
@Schema({ collection: 'deliveryzones', timestamps: true, toJSON: baseToJSON })
export class DeliveryZone {
  /** Nome exibido no painel (ex.: "Centro", "Zona Sul"). */
  @Prop({ required: true, trim: true })
  name: string;

  @Prop({ required: true, min: 0, max: 99999999 })
  zipStart: number;

  @Prop({ required: true, min: 0, max: 99999999 })
  zipEnd: number;

  /** Taxa de entrega em centavos. 0 = frete grátis na zona. */
  @Prop({ required: true, min: 0 })
  fee: number;

  @Prop({ required: true, default: true, index: true })
  isActive: boolean;
}

export const DeliveryZoneSchema = SchemaFactory.createForClass(DeliveryZone);
tenantScoped(DeliveryZoneSchema);

DeliveryZoneSchema.index({ tenantId: 1, zipStart: 1, zipEnd: 1 });
