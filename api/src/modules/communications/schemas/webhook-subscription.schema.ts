import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';
import { tenantScoped } from 'src/common/tenant-scope.plugin';

export const SUBSCRIPTION_STATES = ['healthy', 'failing', 'disabled'] as const;
export type SubscriptionState = (typeof SUBSCRIPTION_STATES)[number];

export type WebhookSubscriptionDocument =
  HydratedDocument<WebhookSubscription>;

/**
 * Endpoint que a loja quer avisar. O segredo fica cifrado com o mesmo cofre
 * das demais credenciais; o dispatcher só o decifra na hora de assinar.
 */
@Schema({
  collection: 'webhooksubscriptions',
  timestamps: true,
  toJSON: baseToJSON,
})
export class WebhookSubscription {
  @Prop({ required: true })
  url: string;

  @Prop({ required: true })
  secretEncrypted: string;

  @Prop({ type: [String], default: [] })
  events: string[];

  @Prop({ required: true, default: false })
  active: boolean;

  @Prop({ required: true, enum: SUBSCRIPTION_STATES, default: 'healthy' })
  state: SubscriptionState;

  /** Falhas seguidas; volta a zero na primeira entrega bem-sucedida. */
  @Prop({ required: true, min: 0, default: 0 })
  consecutiveFailures: number;

  @Prop({ type: Date, default: null })
  lastDeliveryAt: Date | null;

  @Prop({ type: String, default: '', maxlength: 300 })
  lastDeliveryError: string;
}

export const WebhookSubscriptionSchema =
  SchemaFactory.createForClass(WebhookSubscription);
tenantScoped(WebhookSubscriptionSchema);

WebhookSubscriptionSchema.index({ tenantId: 1, url: 1 }, { unique: true });
