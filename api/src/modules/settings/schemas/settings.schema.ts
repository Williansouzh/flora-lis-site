import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';

export type SettingsDocument = HydratedDocument<Settings>;

/** Configurações globais da loja — singleton (sempre 1 documento). */
@Schema({ collection: 'settings', timestamps: true, toJSON: baseToJSON })
export class Settings {
  @Prop({ required: true, min: 0, default: 590 })
  giftCardPrice: number;
}

export const SettingsSchema = SchemaFactory.createForClass(Settings);
