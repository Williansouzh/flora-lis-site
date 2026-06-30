import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';

export type SettingsDocument = HydratedDocument<Settings>;

/** Configurações globais da loja — singleton (sempre 1 documento). */
@Schema({ collection: 'settings', timestamps: true, toJSON: baseToJSON })
export class Settings {
  @Prop({ required: true, min: 0, default: 590 })
  giftCardPrice: number;

  /** Taxa de entrega em centavos. 0 = frete grátis. */
  @Prop({ required: true, min: 0, default: 0 })
  deliveryFee: number;

  /** Email(s) dos admins para alertas de estoque (separados por vírgula). */
  @Prop({ default: '' })
  alertEmails: string;
}

export const SettingsSchema = SchemaFactory.createForClass(Settings);
