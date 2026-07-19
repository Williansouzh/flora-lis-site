import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type PasswordResetDocument = HydratedDocument<PasswordReset>;

/**
 * Token de redefinição de senha do admin (uso único, 30 min). Armazena apenas
 * o HASH do token — o valor real só existe no link enviado por email.
 */
@Schema({ collection: 'passwordresets', timestamps: false })
export class PasswordReset {
  @Prop({ required: true, type: Types.ObjectId })
  adminUserId: Types.ObjectId;

  @Prop({ required: true, index: true })
  tokenHash: string;

  @Prop({ required: true })
  expiresAt: Date;

  @Prop({ default: false })
  used: boolean;
}

export const PasswordResetSchema = SchemaFactory.createForClass(PasswordReset);
// TTL index: MongoDB remove o documento automaticamente após o vencimento.
PasswordResetSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
