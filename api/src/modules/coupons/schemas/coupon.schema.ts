import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';

export type CouponDocument = HydratedDocument<Coupon>;
export type DiscountType = 'percent' | 'fixed';

@Schema({ collection: 'coupons', timestamps: true, toJSON: baseToJSON })
export class Coupon {
  @Prop({ required: true, unique: true, uppercase: true, trim: true })
  code: string;

  @Prop({ required: true, enum: ['percent', 'fixed'] })
  type: DiscountType;

  /** Para 'percent': 0–100 (porcentagem). Para 'fixed': centavos. */
  @Prop({ required: true, min: 0 })
  value: number;

  /** Valor mínimo do pedido para usar o cupom (centavos). 0 = sem mínimo. */
  @Prop({ default: 0 })
  minOrder: number;

  /** Limite de usos. null = ilimitado. */
  @Prop({ default: null, type: Number })
  maxUses: number | null;

  @Prop({ default: 0 })
  usedCount: number;

  @Prop({ default: null, type: Date })
  expiresAt: Date | null;

  @Prop({ default: true })
  isActive: boolean;
}

export const CouponSchema = SchemaFactory.createForClass(Coupon);
// O índice único de `code` já é criado pelo `unique: true` no @Prop acima.
