import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';
import { tenantScoped } from 'src/common/tenant-scope.plugin';

export const MATERIAL_ALLOCATION_STATES = [
  'held',
  'consumed',
  'released',
] as const;
export type MaterialAllocationState =
  (typeof MATERIAL_ALLOCATION_STATES)[number];

export type MaterialAllocationDocument = HydratedDocument<MaterialAllocation>;

/**
 * Material separado para um job. É a ponte entre a receita e o estoque: diz
 * quanto de cada insumo aquele trabalho tem direito de usar.
 *
 * O consumo real (e a perda) entra no incremento 020 — aqui o material é
 * apenas separado, e separar não é gastar.
 */
@Schema({
  collection: 'materialallocations',
  timestamps: true,
  toJSON: baseToJSON,
})
export class MaterialAllocation {
  @Prop({ type: Types.ObjectId, ref: 'AssemblyJob', required: true })
  jobId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'InventoryItem', required: true })
  inventoryItemId: Types.ObjectId;

  /** Quantidade planejada, já com a perda esperada da receita. */
  @Prop({ required: true, min: Number.EPSILON })
  quantity: number;

  @Prop({ required: true, enum: MATERIAL_ALLOCATION_STATES, default: 'held' })
  state: MaterialAllocationState;

  /** Reserva de estoque correspondente; null quando não coube no saldo. */
  @Prop({ type: Types.ObjectId, ref: 'StockReservation', default: null })
  reservationId: Types.ObjectId | null;

  @Prop({ required: true })
  idempotencyKey: string;
}

export const MaterialAllocationSchema =
  SchemaFactory.createForClass(MaterialAllocation);
tenantScoped(MaterialAllocationSchema, { indexTenantId: false });

MaterialAllocationSchema.index(
  { tenantId: 1, idempotencyKey: 1 },
  { unique: true, name: 'tenantId_1_idempotencyKey_1' },
);
MaterialAllocationSchema.index({ tenantId: 1, jobId: 1, state: 1 });
