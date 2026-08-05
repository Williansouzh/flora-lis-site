import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types, Schema as MongooseSchema } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';
import { tenantScoped } from 'src/common/tenant-scope.plugin';

/** Moedas do programa. Pontos são inteiros; cashback é em CENTAVOS. */
export const LOYALTY_KINDS = ['points', 'cashback'] as const;
export type LoyaltyKind = (typeof LOYALTY_KINDS)[number];

export const LOYALTY_REASONS = [
  'order_earned',
  'review_approved',
  'referral',
  'signup_bonus',
  'redeemed',
  'reversed',
  'expired',
  'admin_adjustment',
] as const;
export type LoyaltyReason = (typeof LOYALTY_REASONS)[number];

export const LOYALTY_SOURCE_TYPES = [
  'order',
  'review',
  'referral',
  'admin',
  'system',
] as const;
export type LoyaltySourceType = (typeof LOYALTY_SOURCE_TYPES)[number];

export type LoyaltyEntryDocument = HydratedDocument<LoyaltyEntry>;

/**
 * Razão append-only de pontos e cashback. **Nunca** se edita uma entrada: um
 * estorno é uma entrada nova, de sinal contrário.
 *
 * Por que razão e não um campo `saldo`: cashback é passivo financeiro da loja
 * — dinheiro que ela deve entregar em mercadoria. Um saldo mutável não tem
 * como provar de onde veio, não sobrevive a um webhook repetido e não permite
 * expirar por lote. Aqui, cada crédito é um LOTE com `remaining` e `expiresAt`,
 * e o consumo é FIFO pelo lote que vence primeiro (o cliente nunca perde saldo
 * que poderia ter usado).
 *
 * `dedupeKey` é a garantia de exatamente-uma-vez: é único por loja, então um
 * webhook de pagamento que dispare duas vezes, um retry da outbox ou um duplo
 * clique produzem E11000 na segunda tentativa em vez de creditar em dobro.
 */
@Schema({
  collection: 'loyaltyentries',
  timestamps: { createdAt: true, updatedAt: false },
  toJSON: baseToJSON,
})
export class LoyaltyEntry {
  @Prop({
    type: MongooseSchema.Types.ObjectId,
    ref: 'LoyaltyAccount',
    required: true,
    index: true,
  })
  accountId: Types.ObjectId;

  @Prop({ required: true, enum: LOYALTY_KINDS })
  kind: LoyaltyKind;

  /** Positivo = crédito, negativo = débito. Sem zero. */
  @Prop({ required: true })
  amount: number;

  @Prop({ required: true, enum: LOYALTY_REASONS })
  reason: LoyaltyReason;

  @Prop({ required: true, enum: LOYALTY_SOURCE_TYPES })
  sourceType: LoyaltySourceType;

  /** Id do pedido/avaliação que originou a entrada ('' quando não há). */
  @Prop({ default: '', index: true })
  sourceId: string;

  /** Chave de exatamente-uma-vez. Única POR LOJA. */
  @Prop({ required: true })
  dedupeKey: string;

  /**
   * Saldo ainda disponível DESTE lote (só em créditos). Débitos e entradas
   * de expiração ficam em 0. É o que permite FIFO e expiração por lote.
   */
  @Prop({ required: true, min: 0, default: 0 })
  remaining: number;

  /** Vencimento do lote. `null` = não expira. */
  @Prop({ type: Date, default: null })
  expiresAt: Date | null;

  /** Texto curto exibido no extrato do cliente. */
  @Prop({ default: '', maxlength: 200 })
  description: string;

  createdAt: Date;
}

export const LoyaltyEntrySchema = SchemaFactory.createForClass(LoyaltyEntry);
tenantScoped(LoyaltyEntrySchema);

// Exatamente-uma-vez por loja.
LoyaltyEntrySchema.index({ tenantId: 1, dedupeKey: 1 }, { unique: true });
// Extrato do cliente.
LoyaltyEntrySchema.index({ tenantId: 1, accountId: 1, createdAt: -1 });
// Consumo FIFO e varredura de expiração: só lotes com saldo importam.
LoyaltyEntrySchema.index(
  { tenantId: 1, accountId: 1, kind: 1, expiresAt: 1, createdAt: 1 },
  { partialFilterExpression: { remaining: { $gt: 0 } } },
);
LoyaltyEntrySchema.index(
  { tenantId: 1, kind: 1, expiresAt: 1 },
  { partialFilterExpression: { remaining: { $gt: 0 } } },
);
// Estorno de um pedido cancelado: acha todas as entradas daquele pedido.
LoyaltyEntrySchema.index({ tenantId: 1, sourceType: 1, sourceId: 1 });
