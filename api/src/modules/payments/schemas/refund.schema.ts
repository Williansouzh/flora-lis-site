import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';
import { tenantScoped } from 'src/common/tenant-scope.plugin';

export const REFUND_LEDGER_STATUSES = [
  'requested',
  'completed',
  'failed',
] as const;
export type RefundLedgerStatus = (typeof REFUND_LEDGER_STATUSES)[number];

/** Integral acompanha o cancelamento; parcial é devolução pós-venda. */
export const REFUND_SCOPES = ['full', 'partial'] as const;
export type RefundScope = (typeof REFUND_SCOPES)[number];

/** `manual` = dinheiro devolvido pela loja (PIX direto), sem gateway. */
export const REFUND_LEDGER_METHODS = ['gateway', 'manual'] as const;
export type RefundLedgerMethod = (typeof REFUND_LEDGER_METHODS)[number];

export const REFUND_ACTOR_TYPES = ['user', 'system', 'integration'] as const;
export type RefundActorType = (typeof REFUND_ACTOR_TYPES)[number];

export type RefundDocument = HydratedDocument<Refund>;

/**
 * Ciclo de vida de UMA devolução. O valor é reservado na intenção antes da
 * chamada externa, então dois reembolsos concorrentes nunca ultrapassam o que
 * foi efetivamente pago.
 */
@Schema({
  collection: 'refunds',
  timestamps: true,
  toJSON: baseToJSON,
})
export class Refund {
  @Prop({ required: true, default: 'refund/v1' })
  contractVersion: 'refund/v1';

  @Prop({ required: true, index: true })
  intentId: string;

  @Prop({ required: true })
  orderId: string;

  @Prop({ required: true })
  idempotencyKey: string;

  @Prop({ required: true, enum: REFUND_LEDGER_STATUSES, default: 'requested' })
  status: RefundLedgerStatus;

  @Prop({ required: true, enum: REFUND_SCOPES })
  scope: RefundScope;

  @Prop({ required: true, enum: REFUND_LEDGER_METHODS })
  method: RefundLedgerMethod;

  @Prop({ required: true, min: 0 })
  amount: number;

  @Prop({ required: true, default: 'BRL' })
  currency: string;

  @Prop({ type: String, default: null })
  providerRefundId: string | null;

  /** Identidade operacional, nunca e-mail/nome: o audit log guarda a pessoa. */
  @Prop({ required: true, enum: REFUND_ACTOR_TYPES })
  actorType: RefundActorType;

  @Prop({ default: '' })
  actorId: string;

  @Prop({ default: '', maxlength: 300 })
  reason: string;

  /** Mensagem sanitizada da última falha; nunca token ou payload. */
  @Prop({ default: '', maxlength: 500 })
  lastError: string;

  @Prop({ type: Date, default: null })
  completedAt: Date | null;
}

export const RefundSchema = SchemaFactory.createForClass(Refund);
tenantScoped(RefundSchema);

RefundSchema.index({ tenantId: 1, idempotencyKey: 1 }, { unique: true });
RefundSchema.index({ tenantId: 1, orderId: 1, createdAt: 1 });
RefundSchema.index({ tenantId: 1, status: 1, createdAt: 1 });
