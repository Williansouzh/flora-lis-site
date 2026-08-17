import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';
import { tenantScoped } from 'src/common/tenant-scope.plugin';
import {
  INVENTORY_UNITS,
  InventoryUnit,
} from '../../inventory/schemas/inventory-item.schema';

export const COMPOSITION_VERSION_STATES = ['draft', 'published'] as const;
export type CompositionVersionState =
  (typeof COMPOSITION_VERSION_STATES)[number];

@Schema({ _id: false })
export class RecipeLine {
  @Prop({ required: true, type: Types.ObjectId })
  inventoryItemId: Types.ObjectId;

  @Prop({ required: true, min: Number.EPSILON })
  quantity: number;

  @Prop({ required: true, enum: INVENTORY_UNITS })
  unit: InventoryUnit;

  @Prop({ required: true, min: 0, max: 100, default: 0 })
  expectedWastePercent: number;

  @Prop({ required: true, default: true })
  required: boolean;

  @Prop({ type: String, trim: true, maxlength: 40, default: null })
  flexibleGroup: string | null;
}
const RecipeLineSchema = SchemaFactory.createForClass(RecipeLine);

export type CompositionVersionDocument =
  HydratedDocument<CompositionVersion>;

/** Snapshot de receita. Somente versões em draft podem ser alteradas. */
@Schema({
  collection: 'compositionversions',
  timestamps: true,
  toJSON: baseToJSON,
})
export class CompositionVersion {
  @Prop({ required: true, type: Types.ObjectId })
  templateId: Types.ObjectId;

  @Prop({ required: true, min: 1 })
  version: number;

  @Prop({ required: true, enum: COMPOSITION_VERSION_STATES })
  state: CompositionVersionState;

  @Prop({ type: [RecipeLineSchema], required: true, default: [] })
  lines: RecipeLine[];

  @Prop({ type: Date, default: null })
  publishedAt: Date | null;
}

export const CompositionVersionSchema =
  SchemaFactory.createForClass(CompositionVersion);
tenantScoped(CompositionVersionSchema, { indexTenantId: false });

CompositionVersionSchema.index(
  { tenantId: 1, templateId: 1, version: 1 },
  { unique: true, name: 'tenantId_1_templateId_1_version_1' },
);
CompositionVersionSchema.index({ tenantId: 1, templateId: 1, state: 1 });

