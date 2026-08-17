import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';
import { tenantScoped } from 'src/common/tenant-scope.plugin';

export type CategoryDocument = HydratedDocument<Category>;

/** Taxonomia editorial reutilizável; Product mantém o enum legado na transição. */
@Schema({ collection: 'categories', timestamps: true, toJSON: baseToJSON })
export class Category {
  @Prop({ required: true, trim: true, maxlength: 120 })
  name: string;

  @Prop({ required: true, lowercase: true, trim: true, maxlength: 60 })
  slug: string;

  @Prop({ default: '', trim: true, maxlength: 500 })
  description: string;

  @Prop({ required: true, default: true, index: true })
  isActive: boolean;

  /** Chave técnica usada somente pelo backfill idempotente. */
  @Prop({ type: String, default: null, select: false })
  sourceKey: string | null;
}

export const CategorySchema = SchemaFactory.createForClass(Category);
tenantScoped(CategorySchema, { indexTenantId: false });
CategorySchema.index(
  { tenantId: 1, slug: 1 },
  { unique: true, name: 'tenantId_1_slug_1' },
);
CategorySchema.index(
  { tenantId: 1, sourceKey: 1 },
  {
    unique: true,
    name: 'tenantId_1_sourceKey_1',
    partialFilterExpression: { sourceKey: { $type: 'string' } },
  },
);
CategorySchema.index({ tenantId: 1, isActive: 1, name: 1 });

