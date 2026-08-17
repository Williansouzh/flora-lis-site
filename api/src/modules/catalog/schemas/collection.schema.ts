import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';
import { tenantScoped } from 'src/common/tenant-scope.plugin';

export const COLLECTION_STATES = [
  'inactive',
  'scheduled',
  'active',
  'ended',
] as const;
export type CollectionState = (typeof COLLECTION_STATES)[number];

export interface CollectionVirtuals {
  readonly state: CollectionState;
  readonly isVisibleNow: boolean;
}

export type CollectionDocument = HydratedDocument<Collection> &
  CollectionVirtuals;

/** Curadoria de catálogo com janela opcional; não carrega apresentação de Campaign. */
@Schema({ collection: 'collections', timestamps: true, toJSON: baseToJSON })
export class Collection {
  @Prop({ required: true, trim: true, maxlength: 120 })
  name: string;

  @Prop({ required: true, lowercase: true, trim: true, maxlength: 60 })
  slug: string;

  @Prop({ default: '', trim: true, maxlength: 500 })
  description: string;

  @Prop({ required: true, default: false, index: true })
  isActive: boolean;

  @Prop({ type: Date, default: null })
  startsAt: Date | null;

  @Prop({ type: Date, default: null })
  endsAt: Date | null;
}

export const CollectionSchema = SchemaFactory.createForClass(Collection);
tenantScoped(CollectionSchema, { indexTenantId: false });
CollectionSchema.index(
  { tenantId: 1, slug: 1 },
  { unique: true, name: 'tenantId_1_slug_1' },
);
CollectionSchema.index({ tenantId: 1, isActive: 1, startsAt: 1, endsAt: 1 });

CollectionSchema.virtual('state').get(function (this: Collection): CollectionState {
  if (!this.isActive) return 'inactive';
  const now = Date.now();
  if (this.startsAt && now < this.startsAt.getTime()) return 'scheduled';
  if (this.endsAt && now > this.endsAt.getTime()) return 'ended';
  return 'active';
});

CollectionSchema.virtual('isVisibleNow').get(function (this: Collection): boolean {
  if (!this.isActive) return false;
  const now = Date.now();
  return (
    (!this.startsAt || now >= this.startsAt.getTime()) &&
    (!this.endsAt || now <= this.endsAt.getTime())
  );
});

