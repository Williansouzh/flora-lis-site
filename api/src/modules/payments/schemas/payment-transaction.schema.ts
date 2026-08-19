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

/** Quem observou o fato. `manual` fica reservado à confirmação PIX (009). */
export const PAYMENT_TRANSACTION_SOURCES = [
  'webhook',
  'reconciliation',
  'manual',
] as const;
export type PaymentTransactionSource =
  (typeof PAYMENT_TRANSACTION_SOURCES)[number];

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

  @Prop({ required: true, index: true })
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
