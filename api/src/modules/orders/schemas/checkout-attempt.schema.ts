import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';
import { tenantScoped } from 'src/common/tenant-scope.plugin';

/**
 * Passos do workflow de checkout (D-008). São os pontos em que a tentativa
 * pode morrer — e saber em qual deles morreu é a diferença entre investigar e
 * adivinhar.
 */
export const CHECKOUT_STEPS = [
  'quote',
  'validate',
  'reserve',
  'persist',
  'payment',
] as const;
export type CheckoutStep = (typeof CHECKOUT_STEPS)[number];

export const CHECKOUT_ATTEMPT_STATES = [
  'started',
  'completed',
  'failed',
] as const;
export type CheckoutAttemptState = (typeof CHECKOUT_ATTEMPT_STATES)[number];

export type CheckoutAttemptDocument = HydratedDocument<CheckoutAttempt>;

/**
 * Tentativa de checkout. Registro operacional, não fato de negócio: guarda
 * quais passos passaram e onde parou, **sem PII** — nome, e-mail, telefone e
 * endereço continuam apenas no pedido, que é onde precisam estar.
 */
@Schema({
  collection: 'checkoutattempts',
  timestamps: true,
  toJSON: baseToJSON,
})
export class CheckoutAttempt {
  /** Chave do comando; a mesma do pedido quando a vitrine envia uma. */
  @Prop({ required: true })
  idempotencyKey: string;

  @Prop({ required: true, enum: CHECKOUT_ATTEMPT_STATES, default: 'started' })
  state: CheckoutAttemptState;

  @Prop({ type: [String], enum: CHECKOUT_STEPS, default: [] })
  completedSteps: CheckoutStep[];

  @Prop({ type: String, enum: [...CHECKOUT_STEPS, null], default: null })
  failedStep: CheckoutStep | null;

  @Prop({ type: String, default: null })
  orderId: string | null;

  @Prop({ required: true, default: false })
  strict: boolean;

  @Prop({ required: true, min: 0, default: 0 })
  itemCount: number;

  /** Mensagem sanitizada; nunca payload, token ou dado do comprador. */
  @Prop({ default: '', maxlength: 300 })
  lastError: string;
}

export const CheckoutAttemptSchema =
  SchemaFactory.createForClass(CheckoutAttempt);
tenantScoped(CheckoutAttemptSchema, { indexTenantId: false });

CheckoutAttemptSchema.index({ tenantId: 1, idempotencyKey: 1 });
CheckoutAttemptSchema.index({ tenantId: 1, state: 1, createdAt: -1 });
/** Diagnóstico, não fato: some sozinho em 30 dias. */
CheckoutAttemptSchema.index(
  { createdAt: 1 },
  { expireAfterSeconds: 30 * 24 * 60 * 60 },
);
