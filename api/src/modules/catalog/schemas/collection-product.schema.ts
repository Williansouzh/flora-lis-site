import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';
import { tenantScoped } from 'src/common/tenant-scope.plugin';

export type CollectionProductDocument = HydratedDocument<CollectionProduct>;

/** Membership explícita para manter a ordem curada sem duplicar Product. */
@Schema({ collection: 'collectionproducts', timestamps: true, toJSON: baseToJSON })
export class CollectionProduct {
  @Prop({ required: true, type: Types.ObjectId })
  collectionId: Types.ObjectId;

  @Prop({ required: true, type: Types.ObjectId })
  productId: Types.ObjectId;

  @Prop({ required: true, min: 0 })
  position: number;
}

export const CollectionProductSchema =
  SchemaFactory.createForClass(CollectionProduct);
tenantScoped(CollectionProductSchema, { indexTenantId: false });
CollectionProductSchema.index(
  { tenantId: 1, collectionId: 1, productId: 1 },
  { unique: true, name: 'tenantId_1_collectionId_1_productId_1' },
);
CollectionProductSchema.index({
  tenantId: 1,
  collectionId: 1,
  position: 1,
  _id: 1,
});

