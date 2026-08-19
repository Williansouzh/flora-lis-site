import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';
import { tenantScoped } from 'src/common/tenant-scope.plugin';

/** Trilho que produz a instrução de cobrança. Espelha `Order.paymentRail`. */
export const PAYMENT_INTENT_RAILS = ['mercadopago', 'pix_offline'] as const;
export type PaymentIntentRail = (typeof PAYMENT_INTENT_RAILS)[number];

/**
 * Eixo financeiro de D-006: independente do estado operacional do pedido.
 * `authorized` existe no contrato porque captura em duas etapas é prevista no
 * modelo de domínio; nenhum trilho atual a produz.
 */
export const PAYMENT_INTENT_STATUSES = [
  'requires_action',
  'pending',
  'authorized',
  'paid',
  'failed',
  'cancelled',
  'refunded',
] as const;
export type PaymentIntentStatus = (typeof PAYMENT_INTENT_STATUSES)[number];

export type PaymentIntentDocument = HydratedDocument<PaymentIntent>;

/**
 * Intenção de cobrança de UM pedido. É o agregado financeiro; `Order` mantém
 * a projeção legada (`paymentStatus`, `gatewayPaymentId`, `refundedAmount`)
 * durante a janela de dual-write.
 */
@Schema({
  collection: 'paymentintents',
  timestamps: true,
  toJSON: baseToJSON,
})
export class PaymentIntent {
  @Prop({ required: true, default: 'payment-intent/v1' })
  contractVersion: 'payment-intent/v1';

  @Prop({ required: true })
  orderId: string;

  /**
   * Chave de replay do comando que abriu a intenção. Hoje é derivada do
   * pedido (`order:{orderId}`), o que também sustenta a invariante "uma
   * intenção por pedido" sem um segundo índice único.
   */
  @Prop({ required: true })
  idempotencyKey: string;

  @Prop({ required: true, enum: PAYMENT_INTENT_STATUSES, default: 'requires_action' })
  status: PaymentIntentStatus;

  /** Null enquanto a instrução de pagamento ainda não foi criada. */
  @Prop({ type: String, enum: [...PAYMENT_INTENT_RAILS, null], default: null })
  rail: PaymentIntentRail | null;

  @Prop({ type: String, default: null })
  providerPaymentId: string | null;

  /** Valor devido em centavos, congelado na criação do pedido. */
  @Prop({ required: true, min: 0 })
  amount: number;

  @Prop({ required: true, default: 'BRL' })
  currency: string;

  /** Soma das transactions confirmadas. Nunca decresce. */
  @Prop({ required: true, min: 0, default: 0 })
  paidAmount: number;

  /** Soma dos refunds reservados/concluídos. Guarda `refund <= paid`. */
  @Prop({ required: true, min: 0, default: 0 })
  refundedAmount: number;

  @Prop({ type: Date, default: null })
  paidAt: Date | null;

  /** Intenção sintética criada pelo backfill de pedidos anteriores ao ledger. */
  @Prop({ required: true, default: false })
  legacyImported: boolean;
}

export const PaymentIntentSchema = SchemaFactory.createForClass(PaymentIntent);
tenantScoped(PaymentIntentSchema);

PaymentIntentSchema.index({ tenantId: 1, idempotencyKey: 1 }, { unique: true });
PaymentIntentSchema.index({ tenantId: 1, orderId: 1 });
/*
 * Busca pela referência do provedor. Não é único de propósito: pedidos
 * legados importados pelo backfill podem compartilhar uma referência
 * duvidosa, e recusar a importação seria pior do que aceitá-la marcada.
 */
PaymentIntentSchema.index({ tenantId: 1, providerPaymentId: 1 });
PaymentIntentSchema.index({ tenantId: 1, status: 1, createdAt: -1 });
/*
 * Fila de confirmação manual: PIX da própria loja que continua pendente. É a
 * leitura de D-010 — dinheiro pode ter entrado sem ninguém confirmar.
 */
PaymentIntentSchema.index({ tenantId: 1, rail: 1, status: 1, createdAt: 1 });
