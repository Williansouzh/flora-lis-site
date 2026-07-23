import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';
import { tenantScoped } from 'src/common/tenant-scope.plugin';

export const WEBHOOK_EVENT_STATES = [
  'pending',
  'processing',
  'processed',
  'failed',
] as const;
export type WebhookEventState = (typeof WEBHOOK_EVENT_STATES)[number];
export type PaymentWebhookEventDocument =
  HydratedDocument<PaymentWebhookEvent>;

/**
 * Inbox durável do Mercado Pago. O payload recebido contém apenas o id; os
 * dados financeiros sempre são relidos da API autenticada do provedor.
 */
@Schema({
  collection: 'paymentwebhookevents',
  timestamps: true,
  toJSON: baseToJSON,
})
export class PaymentWebhookEvent {
  @Prop({ required: true, trim: true })
  providerPaymentId: string;

  @Prop({ required: true, enum: WEBHOOK_EVENT_STATES, default: 'pending' })
  state: WebhookEventState;

  @Prop({ required: true, default: 0, min: 0 })
  attempts: number;

  @Prop({ type: Date, default: Date.now })
  lastReceivedAt: Date;

  @Prop({ type: Date, default: Date.now })
  nextAttemptAt: Date;

  @Prop({ type: Date, default: null })
  leaseUntil: Date | null;

  @Prop({ type: Date, default: null })
  processedAt: Date | null;

  @Prop({ type: String, default: '' })
  observedStatus: string;

  /** Mensagem sanitizada; nunca contém token/payload completo. */
  @Prop({ type: String, default: '', maxlength: 500 })
  lastError: string;
}

export const PaymentWebhookEventSchema =
  SchemaFactory.createForClass(PaymentWebhookEvent);
tenantScoped(PaymentWebhookEventSchema);

PaymentWebhookEventSchema.index(
  { tenantId: 1, providerPaymentId: 1 },
  { unique: true },
);
PaymentWebhookEventSchema.index({
  tenantId: 1,
  state: 1,
  nextAttemptAt: 1,
  leaseUntil: 1,
});
