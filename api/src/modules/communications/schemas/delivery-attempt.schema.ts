import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';
import { tenantScoped } from 'src/common/tenant-scope.plugin';

export const DELIVERY_TARGETS = ['notification', 'webhook'] as const;
export type DeliveryTarget = (typeof DELIVERY_TARGETS)[number];

export const ATTEMPT_OUTCOMES = ['delivered', 'failed'] as const;
export type AttemptOutcome = (typeof ATTEMPT_OUTCOMES)[number];

export type DeliveryAttemptDocument = HydratedDocument<DeliveryAttempt>;

/**
 * Registro append-only de cada tentativa de entrega.
 *
 * É o que responde "mandamos ou não mandamos, e o que o outro lado disse".
 * `detail` guarda a resposta **sanitizada e truncada**: log de entrega não é
 * lugar para token, cabeçalho de autenticação nem corpo inteiro do parceiro.
 */
@Schema({ collection: 'deliveryattempts', timestamps: true, toJSON: baseToJSON })
export class DeliveryAttempt {
  @Prop({ required: true, enum: DELIVERY_TARGETS })
  targetType: DeliveryTarget;

  @Prop({ type: MongooseSchema.Types.ObjectId, required: true })
  targetId: Types.ObjectId;

  @Prop({ required: true, min: 1 })
  attempt: number;

  @Prop({ required: true, enum: ATTEMPT_OUTCOMES })
  outcome: AttemptOutcome;

  @Prop({ type: Number, default: null })
  statusCode: number | null;

  @Prop({ type: String, default: '', maxlength: 300 })
  detail: string;

  @Prop({ required: true, min: 0, default: 0 })
  durationMs: number;
}

export const DeliveryAttemptSchema =
  SchemaFactory.createForClass(DeliveryAttempt);
tenantScoped(DeliveryAttemptSchema);

DeliveryAttemptSchema.index(
  { tenantId: 1, targetType: 1, targetId: 1, attempt: 1 },
  { unique: true },
);
DeliveryAttemptSchema.index(
  { createdAt: 1 },
  { expireAfterSeconds: 30 * 24 * 60 * 60 },
);
