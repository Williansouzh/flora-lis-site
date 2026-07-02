import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';
import { tenantScoped } from 'src/common/tenant-scope.plugin';

export type ReviewDocument = HydratedDocument<Review>;

@Schema({ collection: 'reviews', timestamps: { createdAt: true, updatedAt: false }, toJSON: baseToJSON })
export class Review {
  @Prop({ required: true, index: true })
  productId: string;

  @Prop({ required: true })
  customerName: string;

  @Prop({ min: 1, max: 5, required: true })
  rating: number;

  @Prop({ default: '' })
  text: string;

  /** URL de uma foto opcional (upload via S3 ou link). */
  @Prop({ default: null, type: String })
  photoUrl: string | null;

  @Prop({ default: false, index: true })
  isApproved: boolean;

  createdAt: Date;
}

export const ReviewSchema = SchemaFactory.createForClass(Review);
tenantScoped(ReviewSchema);
ReviewSchema.index({ productId: 1, isApproved: 1 });
