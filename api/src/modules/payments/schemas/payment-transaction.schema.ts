import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';
import { tenantScoped } from 'src/common/tenant-scope.plugin';
import { PAYMENT_INTENT_RAILS, PaymentIntentRail } from './payment-intent.schema';

/** Desfecho observado de uma cobrança. Transaction só nasce com fato. */
export const PAYMENT_TRANSACTION_STATUSES = [
  'paid',
  'failed',
  'cancelled',
] as const;
export type PaymentTransactionStatus =
  (typeof PAYMENT_TRANSACTION_STATUSES)[number];

/** Quem observou o fato. `manual` é a confirmação humana de PIX (D-010). */
export const PAYMENT_TRANSACTION_SOURCES = [
  'webhook',
  'reconciliation',
  'manual',
] as const;
export type PaymentTransactionSource =
  (typeof PAYMENT_TRANSACTION_SOURCES)[number];

/** Quem comandou o fato. Confirmação manual sempre tem `user` por trás. */
export const PAYMENT_TRANSACTION_ACTOR_TYPES = [
  'user',
  'system',
  'integration',
] as const;
export type PaymentTransactionActorType =
  (typeof PAYMENT_TRANSACTION_ACTOR_TYPES)[number];

/**
 * O que o operador viu para afirmar que o dinheiro entrou. É metadado, não
 * anexo: o sistema não guarda comprovante, print nem extrato — só a natureza
 * da evidência e uma referência curta que permita reencontrá-la no banco.
 */
export const PAYMENT_EVIDENCE_TYPES = [
  'bank_statement',
  'bank_notification',
  'operator_statement',
] as const;
export type PaymentEvidenceType = (typeof PAYMENT_EVIDENCE_TYPES)[number];

@Schema({ _id: false })
export class PaymentEvidence {
  @Prop({ required: true, enum: PAYMENT_EVIDENCE_TYPES })
  type: PaymentEvidenceType;

  /** Referência curta e sanitizada (ex.: fim do E2E do PIX). Nunca a chave. */
  @Prop({ default: '', maxlength: 80 })
  reference: string;

  @Prop({ default: '', maxlength: 300 })
  note: string;
}
const PaymentEvidenceSchema = SchemaFactory.createForClass(PaymentEvidence);

export type PaymentTransactionDocument = HydratedDocument<PaymentTransaction>;

/**
 * Fato append-only de movimentação de cobrança. Nunca é atualizado: uma nova
 * observação gera um novo documento, e a `idempotencyKey` derivada do evento
 * do provedor impede que a mesma entrega seja contada duas vezes.
 */
@Schema({
  collection: 'paymenttransactions',
  timestamps: { createdAt: true, updatedAt: false },
  toJSON: baseToJSON,
})
export class PaymentTransaction {
  @Prop({ required: true, default: 'payment-transaction/v1' })
  contractVersion: 'payment-transaction/v1';

  @Prop({ required: true })
  intentId: string;

  @Prop({ required: true })
  orderId: string;

  /**
   * Identidade do evento do provedor traduzida em comando local
   * (`{source}:{providerPaymentId}:{status}`). É a chave de deduplicação de
   * webhook repetido — não existe uma segunda chave de provedor concorrente.
   */
  @Prop({ required: true })
  idempotencyKey: string;

  @Prop({ required: true, enum: PAYMENT_TRANSACTION_STATUSES })
  status: PaymentTransactionStatus;

  @Prop({ required: true, enum: PAYMENT_TRANSACTION_SOURCES })
  source: PaymentTransactionSource;

  @Prop({ type: String, enum: [...PAYMENT_INTENT_RAILS, null], default: null })
  rail: PaymentIntentRail | null;

  @Prop({ type: String, default: null })
  providerPaymentId: string | null;

  /** Status bruto do provedor, sem payload: rastreia a tradução aplicada. */
  @Prop({ default: '', maxlength: 60 })
  providerStatus: string;

  @Prop({
    required: true,
    enum: PAYMENT_TRANSACTION_ACTOR_TYPES,
    default: 'integration',
  })
  actorType: PaymentTransactionActorType;

  /** Id do usuário que comandou. Nunca e-mail: a pessoa vive no audit log. */
  @Prop({ default: '' })
  actorId: string;

  /** Identificador externo informado na confirmação (E2E/comprovante). */
  @Prop({ type: String, default: null })
  externalId: string | null;

  /** Presente apenas na confirmação manual. */
  @Prop({ type: PaymentEvidenceSchema, default: null })
  evidence: PaymentEvidence | null;

  @Prop({ required: true, min: 0 })
  amount: number;

  @Prop({ required: true, default: 'BRL' })
  currency: string;

  @Prop({ type: Date, default: Date.now })
  observedAt: Date;

  createdAt: Date;
}

export const PaymentTransactionSchema =
  SchemaFactory.createForClass(PaymentTransaction);
tenantScoped(PaymentTransactionSchema);

PaymentTransactionSchema.index(
  { tenantId: 1, idempotencyKey: 1 },
  { unique: true },
);
PaymentTransactionSchema.index({ tenantId: 1, intentId: 1, createdAt: 1 });
PaymentTransactionSchema.index({ tenantId: 1, orderId: 1, createdAt: 1 });
