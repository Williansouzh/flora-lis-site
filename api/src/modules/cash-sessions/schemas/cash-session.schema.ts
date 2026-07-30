import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';
import { tenantScoped } from 'src/common/tenant-scope.plugin';

export const CASH_MOVEMENT_TYPES = ['sangria', 'suprimento'] as const;
export type CashMovementType = (typeof CASH_MOVEMENT_TYPES)[number];

export const CASH_SESSION_STATUSES = ['open', 'closed'] as const;
export type CashSessionStatus = (typeof CASH_SESSION_STATUSES)[number];

export type CashSessionDocument = HydratedDocument<CashSession>;

/** Retirada (`sangria`) ou reforço (`suprimento`) de dinheiro na gaveta. */
@Schema({ _id: false })
export class CashMovement {
  @Prop({ required: true, enum: CASH_MOVEMENT_TYPES })
  type: CashMovementType;

  /** Valor em centavos. */
  @Prop({ required: true, min: 1 })
  amount: number;

  @Prop({ default: '', maxlength: 200 })
  reason: string;

  @Prop({ type: Date, default: Date.now })
  at: Date;

  /** Nome do operador que fez o lançamento. */
  @Prop({ default: '' })
  by: string;
}
const CashMovementSchema = SchemaFactory.createForClass(CashMovement);

/**
 * Sessão de caixa (turno) de um operador do PDV. Guarda o fundo de troco, as
 * sangrias/suprimentos e, ao fechar, a conferência (esperado × contado ×
 * diferença). As vendas em dinheiro do PDV apontam para a sessão pelo
 * `Order.cashSessionId` — o esperado é calculado a partir delas.
 */
@Schema({ collection: 'cashsessions', timestamps: true, toJSON: baseToJSON })
export class CashSession {
  @Prop({ required: true, index: true })
  operatorId: string;

  @Prop({ default: '' })
  operatorName: string;

  /** Fundo de troco na abertura, em centavos. */
  @Prop({ required: true, min: 0, default: 0 })
  openingFloat: number;

  @Prop({ type: [CashMovementSchema], default: [] })
  movements: CashMovement[];

  @Prop({ enum: CASH_SESSION_STATUSES, default: 'open', index: true })
  status: CashSessionStatus;

  @Prop({ type: Date, default: Date.now })
  openedAt: Date;

  @Prop({ type: Date, default: null })
  closedAt: Date | null;

  /** Preenchidos no fechamento (centavos). */
  @Prop({ type: Number, default: null })
  countedCash: number | null;

  @Prop({ type: Number, default: null })
  expectedCash: number | null;

  @Prop({ type: Number, default: null })
  difference: number | null;
}

export const CashSessionSchema = SchemaFactory.createForClass(CashSession);
tenantScoped(CashSessionSchema);
// No máximo UMA sessão aberta por operador por loja — fecha a corrida de dois
// "abrir caixa" simultâneos no mesmo login.
CashSessionSchema.index(
  { tenantId: 1, operatorId: 1 },
  { unique: true, partialFilterExpression: { status: 'open' } },
);
