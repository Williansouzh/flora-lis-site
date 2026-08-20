import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';
import { tenantScoped } from 'src/common/tenant-scope.plugin';
import {
  NOTIFICATION_TEMPLATE_KEYS,
  type NotificationTemplateKey,
} from './notification-template.schema';

export const DELIVERY_CHANNELS = ['email'] as const;
export type DeliveryChannel = (typeof DELIVERY_CHANNELS)[number];

/** `dead` é a DLQ: parou de tentar e precisa de gente olhando. */
export const NOTIFICATION_DELIVERY_STATES = [
  'pending',
  'delivered',
  'failed',
  'dead',
] as const;
export type NotificationDeliveryState =
  (typeof NOTIFICATION_DELIVERY_STATES)[number];

export type NotificationDocument = HydratedDocument<Notification>;

/**
 * Uma mensagem devida a um cliente, com ciclo de entrega próprio.
 *
 * **Não guarda PII:** nem o endereço completo nem o corpo renderizado. O
 * destinatário é lido do pedido no momento do envio — que é onde ele já
 * precisa estar — e aqui fica apenas a máscara, para o log operacional.
 */
@Schema({ collection: 'notifications', timestamps: true, toJSON: baseToJSON })
export class Notification {
  @Prop({ required: true })
  eventType: string;

  @Prop({ required: true, default: 'order' })
  aggregateType: string;

  @Prop({ type: MongooseSchema.Types.ObjectId, required: true })
  aggregateId: Types.ObjectId;

  @Prop({ required: true, enum: DELIVERY_CHANNELS, default: 'email' })
  channel: DeliveryChannel;

  @Prop({ required: true, enum: NOTIFICATION_TEMPLATE_KEYS })
  templateKey: NotificationTemplateKey;

  @Prop({ required: true, min: 1 })
  templateVersion: number;

  /** Assunto realmente enviado, para o log de entrega. */
  @Prop({ required: true, maxlength: 200 })
  subject: string;

  /** `an***@gmail.com` — identifica o destinatário sem repetir o endereço. */
  @Prop({ required: true, maxlength: 120 })
  recipientMasked: string;

  @Prop({
    required: true,
    enum: NOTIFICATION_DELIVERY_STATES,
    default: 'pending',
  })
  state: NotificationDeliveryState;

  @Prop({ required: true, min: 0, default: 0 })
  attempts: number;

  @Prop({ type: Date, default: Date.now })
  nextAttemptAt: Date;

  @Prop({ type: Date, default: null })
  leaseUntil: Date | null;

  @Prop({ type: Date, default: null })
  deliveredAt: Date | null;

  @Prop({ type: String, default: '', maxlength: 300 })
  lastError: string;

  /** Referências operacionais para o reenvio (status, por exemplo). Sem PII. */
  @Prop({ type: MongooseSchema.Types.Mixed, default: {} })
  context: Record<string, unknown>;

  @Prop({ required: true })
  idempotencyKey: string;
}

export const NotificationSchema = SchemaFactory.createForClass(Notification);
tenantScoped(NotificationSchema);

NotificationSchema.index({ tenantId: 1, idempotencyKey: 1 }, { unique: true });
NotificationSchema.index({
  tenantId: 1,
  state: 1,
  nextAttemptAt: 1,
  leaseUntil: 1,
});
NotificationSchema.index({ tenantId: 1, aggregateId: 1, createdAt: -1 });
