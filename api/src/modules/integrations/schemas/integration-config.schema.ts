import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';
import { tenantScoped } from 'src/common/tenant-scope.plugin';

export type IntegrationConfigDocument = HydratedDocument<IntegrationConfig>;

@Schema({ timestamps: true, toJSON: baseToJSON })
export class IntegrationConfig {
  @Prop({ default: '' }) webhookUrl: string;
  @Prop({ default: '' }) webhookSecretEncrypted: string;
  @Prop({ default: false }) webhookActive: boolean;
  @Prop({
    type: [String],
    default: ['order.created', 'order.placed', 'order.status_changed'],
  })
  webhookEvents: string[];
  @Prop({ type: Date, default: null }) lastDeliveryAt: Date | null;
  @Prop({ default: '' }) lastDeliveryError: string;
}

export const IntegrationConfigSchema = SchemaFactory.createForClass(IntegrationConfig);
tenantScoped(IntegrationConfigSchema, { indexTenantId: false });
IntegrationConfigSchema.index({ tenantId: 1 }, { unique: true });
