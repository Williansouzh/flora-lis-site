import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';
import { tenantScoped } from 'src/common/tenant-scope.plugin';

/**
 * Causa estruturada da perda. Sem isso, "perda" vira um balde onde cabe tudo —
 * e ninguém descobre se o problema é compra, manuseio ou receita.
 */
export const WASTE_REASONS = [
  'quebra',
  'murcha',
  'aparo',
  'sobra',
  'erro_montagem',
  'outro',
] as const;
export type WasteReason = (typeof WASTE_REASONS)[number];

export type WasteRecordDocument = HydratedDocument<WasteRecord>;

/** Perda registrada na bancada, ligada ao job quando houver. */
@Schema({
  collection: 'wasterecords',
  timestamps: { createdAt: true, updatedAt: false },
  toJSON: baseToJSON,
})
export class WasteRecord {
  @Prop({ type: Types.ObjectId, ref: 'AssemblyJob', default: null })
  jobId: Types.ObjectId | null;

  @Prop({ type: Types.ObjectId, ref: 'InventoryItem', required: true })
  inventoryItemId: Types.ObjectId;

  @Prop({ required: true, min: Number.EPSILON })
  quantity: number;

  @Prop({ required: true, enum: WASTE_REASONS })
  reason: WasteReason;

  @Prop({ required: true, min: 0, default: 0 })
  totalCost: number;

  @Prop({ type: Types.ObjectId, ref: 'StockMovement', default: null })
  movementId: Types.ObjectId | null;

  /** Quem registrou; o nome fica no audit log, não aqui. */
  @Prop({ default: '' })
  actorId: string;

  @Prop({ default: '', maxlength: 300 })
  note: string;

  @Prop({ required: true })
  idempotencyKey: string;

  createdAt: Date;
}

export const WasteRecordSchema = SchemaFactory.createForClass(WasteRecord);
tenantScoped(WasteRecordSchema, { indexTenantId: false });

WasteRecordSchema.index(
  { tenantId: 1, idempotencyKey: 1 },
  { unique: true, name: 'tenantId_1_idempotencyKey_1' },
);
WasteRecordSchema.index({ tenantId: 1, reason: 1, createdAt: -1 });
WasteRecordSchema.index({ tenantId: 1, jobId: 1, createdAt: 1 });
