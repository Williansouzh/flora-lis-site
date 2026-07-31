import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type ImpersonationGrantDocument = HydratedDocument<ImpersonationGrant>;

/** Grant global, opaco, de uso único para transferir a sessão entre domínios. */
@Schema({ collection: 'impersonationgrants', timestamps: true })
export class ImpersonationGrant {
  @Prop({ required: true, unique: true, index: true })
  codeHash: string;

  @Prop({ required: true, type: Types.ObjectId, index: true })
  tenantId: Types.ObjectId;

  @Prop({ required: true, type: Types.ObjectId })
  adminUserId: Types.ObjectId;

  @Prop({ required: true, type: Types.ObjectId })
  impersonatedBy: Types.ObjectId;

  @Prop({ required: true })
  expiresAt: Date;

  @Prop({ default: false })
  used: boolean;
}

export const ImpersonationGrantSchema = SchemaFactory.createForClass(ImpersonationGrant);
ImpersonationGrantSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
