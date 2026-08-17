import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';
import { tenantScoped } from 'src/common/tenant-scope.plugin';

export const INVENTORY_ITEM_TYPES = ['material', 'finished_good'] as const;
export type InventoryItemType = (typeof INVENTORY_ITEM_TYPES)[number];

export const INVENTORY_UNITS = ['stem', 'unit', 'bundle', 'meter'] as const;
export type InventoryUnit = (typeof INVENTORY_UNITS)[number];

export type InventoryItemDocument = HydratedDocument<InventoryItem>;

/** Material ou item pronto controlado pelo contexto de Inventory. */
@Schema({ collection: 'inventoryitems', timestamps: true, toJSON: baseToJSON })
export class InventoryItem {
  /** Código operacional único por loja; não é o SKU editorial do Product. */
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

  @Prop({ required: true, enum: INVENTORY_ITEM_TYPES })
  type: InventoryItemType;

  @Prop({ required: true, enum: INVENTORY_UNITS })
  unit: InventoryUnit;

  @Prop({ required: true, default: true })
  lotTracked: boolean;

  /** Vida útil padrão; null significa que não há validade padrão. */
  @Prop({ type: Number, default: null, min: 0, max: 3650 })
  defaultShelfLifeDays: number | null;

  @Prop({ required: true, default: true, index: true })
  isActive: boolean;

  /** Chave técnica usada somente por backfills idempotentes. */
  @Prop({ type: String, default: null, select: false })
  sourceKey: string | null;
}

export const InventoryItemSchema = SchemaFactory.createForClass(InventoryItem);
tenantScoped(InventoryItemSchema, { indexTenantId: false });

InventoryItemSchema.index(
  { tenantId: 1, code: 1 },
  { unique: true, name: 'tenantId_1_code_1' },
);
InventoryItemSchema.index(
  { tenantId: 1, sourceKey: 1 },
  {
    unique: true,
    name: 'tenantId_1_sourceKey_1',
    partialFilterExpression: { sourceKey: { $type: 'string' } },
  },
);
InventoryItemSchema.index({ tenantId: 1, type: 1, isActive: 1 });
