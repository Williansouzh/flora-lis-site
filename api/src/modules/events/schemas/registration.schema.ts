import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';
import { tenantScoped } from 'src/common/tenant-scope.plugin';

export type RegistrationDocument = HydratedDocument<Registration>;

/**
 * Inscrição em um evento. No frontend mock esses dados eram VALIDADOS e
 * DESCARTADOS — aqui eles são persistidos e a inscrição vira uma operação
 * atômica junto ao incremento de `registered` no evento.
 */
@Schema({ timestamps: true, toJSON: baseToJSON })
export class Registration {
  @Prop({ type: Types.ObjectId, ref: 'Event', required: true, index: true })
  eventId: Types.ObjectId;

  @Prop({ required: true, trim: true })
  name: string;

  @Prop({ required: true })
  phone: string;

  @Prop({ type: String, default: null })
  email: string | null;
}

export const RegistrationSchema = SchemaFactory.createForClass(Registration);
tenantScoped(RegistrationSchema);
