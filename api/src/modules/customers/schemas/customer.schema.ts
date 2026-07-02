import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';
import { tenantScoped } from 'src/common/tenant-scope.plugin';

export type CustomerDocument = HydratedDocument<Customer>;

/**
 * Cliente da loja. O login é OPCIONAL — serve para acompanhar pedidos e
 * agilizar o checkout. `passwordHash` nunca é serializado.
 */
@Schema({ timestamps: true, toJSON: baseToJSON })
export class Customer {
  @Prop({ required: true, trim: true })
  name: string;

  @Prop({ required: true, lowercase: true, trim: true })
  email: string;

  @Prop({ required: true })
  passwordHash: string;

  @Prop({ default: '' })
  phone: string;

  /** Adicionado pelo plugin `tenantScoped` — declarado para tipagem. */
  tenantId: Types.ObjectId;
}

export const CustomerSchema = SchemaFactory.createForClass(Customer);
tenantScoped(CustomerSchema);

// Email único POR LOJA (o mesmo cliente pode ter conta em lojas diferentes).
CustomerSchema.index({ tenantId: 1, email: 1 }, { unique: true });
