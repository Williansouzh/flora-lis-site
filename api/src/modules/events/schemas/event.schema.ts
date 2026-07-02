import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';
import { tenantScoped } from 'src/common/tenant-scope.plugin';

export type EventDocument = HydratedDocument<Event>;

/**
 * Evento/workshop. `price` em centavos (0 = gratuito).
 * `registered`/`capacity` controlam as vagas (nunca `registered > capacity`).
 */
@Schema({ timestamps: true, toJSON: baseToJSON })
export class Event {
  @Prop({ required: true, trim: true })
  slug: string;

  @Prop({ required: true, trim: true })
  title: string;

  @Prop({ required: true })
  shortDescription: string;

  @Prop({ required: true })
  description: string;

  @Prop({ required: true })
  date: string;

  @Prop({ required: true })
  location: string;

  @Prop({ required: true })
  image: string;

  @Prop({ required: true, min: 0, default: 0 })
  price: number;

  @Prop({ required: true, min: 1 })
  capacity: number;

  @Prop({ required: true, min: 0, default: 0 })
  registered: number;

  @Prop({ required: true, default: true, index: true })
  isActive: boolean;
}

export const EventSchema = SchemaFactory.createForClass(Event);
tenantScoped(EventSchema);

// Slug único POR LOJA (era global na era single-tenant).
EventSchema.index({ tenantId: 1, slug: 1 }, { unique: true });
