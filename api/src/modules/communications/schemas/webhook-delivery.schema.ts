import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';
import { tenantScoped } from 'src/common/tenant-scope.plugin';

export const WEBHOOK_DELIVERY_STATES = [
  'pending',
  'delivered',
  'failed',
  'dead',
] as const;
export type WebhookDeliveryState = (typeof WEBHOOK_DELIVERY_STATES)[number];

export type WebhookDeliveryDocument = HydratedDocument<WebhookDelivery>;

/**
 * Uma entrega devida a um endpoint. É por assinatura, não por evento: um
 * parceiro fora do ar não segura a entrega do outro, e o retry é dele.
 */
@Schema({ collection: 'webhookdeliveries', timestamps: true, toJSON: baseToJSON })
export class WebhookDelivery {
  @Prop({ type: MongooseSchema.Types.ObjectId, required: true })
  subscriptionId: Types.ObjectId;

  @Prop({ required: true })
  eventType: string;

  /** Id do evento de origem: é ele que torna a entrega idempotente. */
  @Prop({ required: true })
  eventId: string;

  @Prop({ type: MongooseSchema.Types.Mixed, required: true, default: {} })
  payload: Record<string, unknown>;

  @Prop({
    required: true,
    enum: WEBHOOK_DELIVERY_STATES,
    default: 'pending',
  })
  state: WebhookDeliveryState;

  @Prop({ required: true, min: 0, default: 0 })
  attempts: number;

  @Prop({ type: Date, default: Date.now })
  nextAttemptAt: Date;

  @Prop({ type: Date, default: null })
  leaseUntil: Date | null;

  @Prop({ type: Date, default: null })
  deliveredAt: Date | null;

  @Prop({ type: Number, default: null })
  statusCode: number | null;

  @Prop({ type: String, default: '', maxlength: 300 })
  lastError: string;
}

export const WebhookDeliverySchema =
  SchemaFactory.createForClass(WebhookDelivery);
tenantScoped(WebhookDeliverySchema);

WebhookDeliverySchema.index(
  { tenantId: 1, subscriptionId: 1, eventId: 1 },
  { unique: true },
);
WebhookDeliverySchema.index({
  tenantId: 1,
  state: 1,
  nextAttemptAt: 1,
  leaseUntil: 1,
});
WebhookDeliverySchema.index(
  { deliveredAt: 1 },
  {
    expireAfterSeconds: 30 * 24 * 60 * 60,
    partialFilterExpression: { deliveredAt: { $type: 'date' } },
  },
);
