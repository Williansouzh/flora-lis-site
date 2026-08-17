import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';
import { tenantScoped } from 'src/common/tenant-scope.plugin';
import { VARIANT_ID_PATTERN } from '../../products/product-variants';

export type VariantInventoryLinkDocument =
  HydratedDocument<VariantInventoryLink>;

/** Vínculo explícito entre a unidade vendável e seu item de estoque pronto. */
@Schema({
  collection: 'variantinventorylinks',
  timestamps: true,
  toJSON: baseToJSON,
})
export class VariantInventoryLink {
  @Prop({ type: Types.ObjectId, ref: 'Product', required: true })
  productId: Types.ObjectId;

  @Prop({ required: true, match: VARIANT_ID_PATTERN })
  variantId: string;

  @Prop({ type: Types.ObjectId, ref: 'InventoryItem', required: true })
  inventoryItemId: Types.ObjectId;

  @Prop({ required: true, default: true })
  isActive: boolean;
}

export const VariantInventoryLinkSchema =
  SchemaFactory.createForClass(VariantInventoryLink);
tenantScoped(VariantInventoryLinkSchema, { indexTenantId: false });

VariantInventoryLinkSchema.index(
  { tenantId: 1, variantId: 1 },
  { unique: true, name: 'tenantId_1_variantId_1' },
);
VariantInventoryLinkSchema.index({
  tenantId: 1,
  inventoryItemId: 1,
  isActive: 1,
});

