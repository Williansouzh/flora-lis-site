import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';
import { tenantScoped } from 'src/common/tenant-scope.plugin';
import { VARIANT_ID_PATTERN } from '../../products/product-variants';

export const COMPOSITION_STATUSES = ['active', 'archived'] as const;
export type CompositionStatus = (typeof COMPOSITION_STATUSES)[number];

export type CompositionTemplateDocument =
  HydratedDocument<CompositionTemplate>;

/** Identidade estável da receita de uma variant; o conteúdo vive em versões. */
@Schema({
  collection: 'compositiontemplates',
  timestamps: true,
  toJSON: baseToJSON,
})
export class CompositionTemplate {
  @Prop({ required: true, type: Types.ObjectId })
  productId: Types.ObjectId;

  @Prop({ required: true, match: VARIANT_ID_PATTERN })
  variantId: string;

  @Prop({ required: true, enum: COMPOSITION_STATUSES, default: 'active' })
  status: CompositionStatus;

  /** Revisão do agregado usada como compare-and-swap em edição/publicação. */
  @Prop({ required: true, min: 1, default: 1 })
  revision: number;

  @Prop({ type: Types.ObjectId, default: null })
  draftVersionId: Types.ObjectId | null;

  @Prop({ type: Types.ObjectId, default: null })
  publishedVersionId: Types.ObjectId | null;
}

export const CompositionTemplateSchema =
  SchemaFactory.createForClass(CompositionTemplate);
tenantScoped(CompositionTemplateSchema, { indexTenantId: false });

CompositionTemplateSchema.index(
  { tenantId: 1, variantId: 1 },
  { unique: true, name: 'tenantId_1_variantId_1' },
);
CompositionTemplateSchema.index({ tenantId: 1, status: 1, updatedAt: -1 });

