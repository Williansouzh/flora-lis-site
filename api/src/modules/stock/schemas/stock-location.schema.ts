import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';
import { tenantScoped } from 'src/common/tenant-scope.plugin';

/** Código do local criado pelo backfill; toda loja começa com um só. */
export const DEFAULT_STOCK_LOCATION_CODE = 'PRINCIPAL';

export type StockLocationDocument = HydratedDocument<StockLocation>;

/**
 * Onde o estoque está. Existe desde já porque saldo sem local é um saldo que
 * não sabe responder "onde"; a loja com um único depósito continua com um
 * único documento e nenhuma escolha a fazer.
 */
@Schema({ collection: 'stocklocations', timestamps: true, toJSON: baseToJSON })
export class StockLocation {
  @Prop({
    required: true,
    trim: true,
    uppercase: true,
    maxlength: 40,
    match: /^[A-Za-z0-9._-]+$/,
  })
  code: string;

  @Prop({ required: true, trim: true, maxlength: 120 })
  name: string;

  /** Local usado quando o chamador não escolhe. Um por loja. */
  @Prop({ required: true, default: false })
  isDefault: boolean;

  @Prop({ required: true, default: true })
  isActive: boolean;
}

export const StockLocationSchema = SchemaFactory.createForClass(StockLocation);
tenantScoped(StockLocationSchema, { indexTenantId: false });

StockLocationSchema.index(
  { tenantId: 1, code: 1 },
  { unique: true, name: 'tenantId_1_code_1' },
);
StockLocationSchema.index(
  { tenantId: 1, isDefault: 1 },
  {
    unique: true,
    name: 'tenantId_1_isDefault_1',
    partialFilterExpression: { isDefault: true },
  },
);
