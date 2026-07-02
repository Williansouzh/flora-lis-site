import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';
import { tenantScoped } from 'src/common/tenant-scope.plugin';

export type PickupPointDocument = HydratedDocument<PickupPoint>;

/**
 * Ponto de retirada configurável pelo painel. O cliente pode optar por retirar
 * o pedido em um destes locais em vez de receber em casa.
 */
@Schema({ timestamps: true, toJSON: baseToJSON })
export class PickupPoint {
  @Prop({ required: true, trim: true })
  name: string;

  @Prop({ required: true, trim: true })
  street: string;

  @Prop({ required: true, trim: true })
  number: string;

  @Prop({ default: '' })
  complement: string;

  @Prop({ required: true, trim: true })
  neighborhood: string;

  @Prop({ required: true, trim: true })
  city: string;

  @Prop({ required: true, trim: true })
  state: string;

  @Prop({ required: true, trim: true })
  zipCode: string;

  /** Horário de funcionamento, texto livre (ex.: "Seg–Sex 9h–18h"). */
  @Prop({ default: '' })
  hours: string;

  @Prop({ required: true, default: true, index: true })
  isActive: boolean;
}

export const PickupPointSchema = SchemaFactory.createForClass(PickupPoint);
tenantScoped(PickupPointSchema);
