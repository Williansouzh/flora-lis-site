import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';
import { tenantScoped } from 'src/common/tenant-scope.plugin';

export type MaterialConsumptionDocument =
  HydratedDocument<MaterialConsumption>;

/**
 * Material realmente gasto por um job. Append-only: consumo é fato, e fato não
 * se edita — engano vira novo registro de ajuste, nunca reescrita do passado.
 */
@Schema({
  collection: 'materialconsumptions',
  timestamps: { createdAt: true, updatedAt: false },
  toJSON: baseToJSON,
})
export class MaterialConsumption {
  @Prop({ type: Types.ObjectId, ref: 'AssemblyJob', required: true })
  jobId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'InventoryItem', required: true })
  inventoryItemId: Types.ObjectId;

  @Prop({ required: true, min: Number.EPSILON })
  quantity: number;

  /** Quanto a receita previa; a diferença é o yield real da bancada. */
  @Prop({ required: true, min: 0 })
  expectedQuantity: number;

  /** Custo dos lotes consumidos, em centavos. */
  @Prop({ required: true, min: 0, default: 0 })
  totalCost: number;

  @Prop({ type: Types.ObjectId, ref: 'StockMovement', default: null })
  movementId: Types.ObjectId | null;

  @Prop({ required: true })
  idempotencyKey: string;

  createdAt: Date;
}

export const MaterialConsumptionSchema =
  SchemaFactory.createForClass(MaterialConsumption);
tenantScoped(MaterialConsumptionSchema, { indexTenantId: false });

MaterialConsumptionSchema.index(
  { tenantId: 1, idempotencyKey: 1 },
  { unique: true, name: 'tenantId_1_idempotencyKey_1' },
);
MaterialConsumptionSchema.index({ tenantId: 1, jobId: 1, createdAt: 1 });
MaterialConsumptionSchema.index({
  tenantId: 1,
  inventoryItemId: 1,
  createdAt: -1,
});
