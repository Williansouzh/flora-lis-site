import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';
import { tenantScoped } from 'src/common/tenant-scope.plugin';

/**
 * Contra o que o saldo projetado foi comparado:
 * - `ledger`: soma dos movimentos do item/local;
 * - `legacy_stock`: `Product.stock`, a verdade atual da disponibilidade;
 * - `lots`: soma dos lotes do produto (FEFO best-effort).
 */
export const STOCK_DISCREPANCY_KINDS = [
  'ledger',
  'legacy_stock',
  'lots',
] as const;
export type StockDiscrepancyKind = (typeof STOCK_DISCREPANCY_KINDS)[number];

export type StockDiscrepancyDocument = HydratedDocument<StockDiscrepancy>;

/** Uma diferença encontrada por uma run. Registro, não correção. */
@Schema({
  collection: 'stockdiscrepancies',
  timestamps: { createdAt: true, updatedAt: false },
  toJSON: baseToJSON,
})
export class StockDiscrepancy {
  @Prop({ type: Types.ObjectId, ref: 'StockReconciliationRun', required: true })
  runId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'InventoryItem', required: true })
  inventoryItemId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'StockLocation', required: true })
  locationId: Types.ObjectId;

  /** Produto correspondente, quando o item veio do catálogo legado. */
  @Prop({ type: Types.ObjectId, ref: 'Product', default: null })
  productId: Types.ObjectId | null;

  @Prop({ required: true, enum: STOCK_DISCREPANCY_KINDS })
  kind: StockDiscrepancyKind;

  /** O que a fonte comparada diz. */
  @Prop({ required: true })
  expected: number;

  /** O que a projection diz. */
  @Prop({ required: true })
  actual: number;

  /** `actual - expected`: positivo é sobra na projection. */
  @Prop({ required: true })
  delta: number;

  createdAt: Date;
}

export const StockDiscrepancySchema =
  SchemaFactory.createForClass(StockDiscrepancy);
tenantScoped(StockDiscrepancySchema, { indexTenantId: false });

StockDiscrepancySchema.index({ tenantId: 1, runId: 1, createdAt: 1 });
StockDiscrepancySchema.index({ tenantId: 1, inventoryItemId: 1, createdAt: -1 });
StockDiscrepancySchema.index(
  { createdAt: 1 },
  { expireAfterSeconds: 90 * 24 * 60 * 60 },
);
