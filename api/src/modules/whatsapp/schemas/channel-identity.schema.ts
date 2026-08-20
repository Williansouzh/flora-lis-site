import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';
import { tenantScoped } from 'src/common/tenant-scope.plugin';
import { CHANNELS, type Channel } from './conversation-ref.schema';

export type ChannelIdentityDocument = HydratedDocument<ChannelIdentity>;

/**
 * "Este número é este cliente." Sobrevive às conversas: identificar de novo a
 * cada atendimento faria a loja perguntar o nome de quem já comprou dez vezes.
 */
@Schema({
  collection: 'channelidentities',
  timestamps: true,
  toJSON: baseToJSON,
})
export class ChannelIdentity {
  @Prop({ required: true, enum: CHANNELS, default: 'whatsapp' })
  channel: Channel;

  @Prop({ required: true })
  externalId: string;

  @Prop({ type: MongooseSchema.Types.ObjectId, required: true })
  customerId: Types.ObjectId;

  @Prop({ type: Date, default: Date.now })
  linkedAt: Date;
}

export const ChannelIdentitySchema =
  SchemaFactory.createForClass(ChannelIdentity);
tenantScoped(ChannelIdentitySchema);

ChannelIdentitySchema.index(
  { tenantId: 1, channel: 1, externalId: 1 },
  { unique: true },
);
ChannelIdentitySchema.index({ tenantId: 1, customerId: 1 });
