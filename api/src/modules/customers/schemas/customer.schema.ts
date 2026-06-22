import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';

export type CustomerDocument = HydratedDocument<Customer>;

/**
 * Cliente da loja. O login é OPCIONAL — serve para acompanhar pedidos e
 * agilizar o checkout. `passwordHash` nunca é serializado.
 */
@Schema({ timestamps: true, toJSON: baseToJSON })
export class Customer {
  @Prop({ required: true, trim: true })
  name: string;

  @Prop({ required: true, unique: true, lowercase: true, trim: true, index: true })
  email: string;

  @Prop({ required: true })
  passwordHash: string;

  @Prop({ default: '' })
  phone: string;
}

export const CustomerSchema = SchemaFactory.createForClass(Customer);
