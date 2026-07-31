import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type OtpDocument = HydratedDocument<Otp>;

@Schema({ collection: 'otps', timestamps: false })
export class Otp {
  @Prop({ required: true, type: Types.ObjectId })
  adminUserId: Types.ObjectId;

  /** HMAC-SHA-256 do código; o OTP nunca é persistido em claro. */
  @Prop({ required: true })
  codeHash: string;

  @Prop({ required: true })
  expiresAt: Date;

  @Prop({ default: false })
  used: boolean;
}

export const OtpSchema = SchemaFactory.createForClass(Otp);
// TTL index: MongoDB remove o documento automaticamente após o vencimento.
OtpSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
