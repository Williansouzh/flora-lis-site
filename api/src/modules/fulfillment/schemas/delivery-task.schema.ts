import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';
import { tenantScoped } from 'src/common/tenant-scope.plugin';

export const DELIVERY_TASK_STATES = [
  'open',
  'delivered',
  'failed',
  'cancelled',
] as const;
export type DeliveryTaskState = (typeof DELIVERY_TASK_STATES)[number];

export type DeliveryTaskDocument = HydratedDocument<DeliveryTask>;

/**
 * Última milha: quem saiu com o pedido e o que aconteceu. Guarda tentativas
 * porque entrega falha por motivo banal — ninguém em casa — e a segunda
 * tentativa não é um pedido novo.
 *
 * Não guarda endereço: ele já está no pedido, e copiá-lo aqui só espalharia
 * PII por mais uma coleção.
 */
@Schema({ collection: 'deliverytasks', timestamps: true, toJSON: baseToJSON })
export class DeliveryTask {
  @Prop({ type: Types.ObjectId, ref: 'Fulfillment', required: true })
  fulfillmentId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Order', required: true })
  orderId: Types.ObjectId;

  @Prop({ required: true, enum: DELIVERY_TASK_STATES, default: 'open' })
  state: DeliveryTaskState;

  /** Identificação do entregador (nome curto ou id do parceiro). */
  @Prop({ default: '', maxlength: 120 })
  courier: string;

  @Prop({ default: '', maxlength: 60 })
  trackingCode: string;

  @Prop({ required: true, min: 0, default: 0 })
  attempts: number;

  @Prop({ type: Date, default: null })
  lastAttemptAt: Date | null;

  @Prop({ default: '', maxlength: 300 })
  failureReason: string;
}

export const DeliveryTaskSchema = SchemaFactory.createForClass(DeliveryTask);
tenantScoped(DeliveryTaskSchema, { indexTenantId: false });

DeliveryTaskSchema.index({ tenantId: 1, fulfillmentId: 1, createdAt: -1 });
DeliveryTaskSchema.index({ tenantId: 1, state: 1, createdAt: -1 });
