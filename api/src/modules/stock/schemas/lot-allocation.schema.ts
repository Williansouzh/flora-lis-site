import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';
import { tenantScoped } from 'src/common/tenant-scope.plugin';

/** De onde veio a saída que consumiu o lote. */
export const LOT_ALLOCATION_PURPOSES = [
  'sale',
  'loss',
  'adjustment',
  'production',
] as const;
export type LotAllocationPurpose = (typeof LOT_ALLOCATION_PURPOSES)[number];

export type LotAllocationDocument = HydratedDocument<LotAllocation>;

/**
 * Quanto de cada lote uma saída consumiu. É o elo que faltava entre movimento
 * e perecibilidade: sem ele, "saíram 3 rosas" não diz quais rosas saíram, e
 * nem custo real nem rastreio de validade são reconstruíveis.
 */
@Schema({
  collection: 'lotallocations',
  timestamps: { createdAt: true, updatedAt: false },
  toJSON: baseToJSON,
})
export class LotAllocation {
  @Prop({ type: Types.ObjectId, ref: 'StockLot', required: true })
  lotId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'InventoryItem', required: true })
  inventoryItemId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'StockLocation', required: true })
  locationId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'StockMovement', default: null })
  movementId: Types.ObjectId | null;

  @Prop({ required: true, enum: LOT_ALLOCATION_PURPOSES })
  purpose: LotAllocationPurpose;

  /** Pedido, ajuste ou perda que originou a saída. */
  @Prop({ default: '' })
  ownerId: string;

  @Prop({ required: true, min: 1 })
  quantity: number;

  /** Custo unitário congelado do lote consumido (centavos), quando existe. */
  @Prop({ type: Number, default: null, min: 0 })
  unitCost: number | null;

  /** Validade do lote consumido: preserva o rastreio depois do lote zerar. */
  @Prop({ type: Date, default: null })
  expiresAt: Date | null;

  /** Chave do comando: replay não consome lote duas vezes. */
  @Prop({ required: true })
  idempotencyKey: string;

  createdAt: Date;
}

export const LotAllocationSchema = SchemaFactory.createForClass(LotAllocation);
tenantScoped(LotAllocationSchema, { indexTenantId: false });

LotAllocationSchema.index(
  { tenantId: 1, idempotencyKey: 1 },
  { unique: true, name: 'tenantId_1_idempotencyKey_1' },
);
LotAllocationSchema.index({ tenantId: 1, lotId: 1, createdAt: 1 });
LotAllocationSchema.index({ tenantId: 1, ownerId: 1, createdAt: 1 });
