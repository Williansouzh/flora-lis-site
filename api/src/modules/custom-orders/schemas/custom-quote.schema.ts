import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';
import { tenantScoped } from 'src/common/tenant-scope.plugin';

/**
 * Ciclo do orçamento (D-018): rascunho → enviado → resposta do cliente →
 * conversão. `expired` existe porque preço de flor não vale para sempre.
 */
export const QUOTE_STATES = [
  'draft',
  'published',
  'accepted',
  'rejected',
  'expired',
  'converted',
] as const;
export type QuoteState = (typeof QUOTE_STATES)[number];

/** Linha do orçamento: o que a loja está propondo montar e por quanto. */
@Schema({ _id: false })
export class QuoteLine {
  @Prop({ required: true, maxlength: 200 }) description: string;
  @Prop({ required: true, min: 1 }) quantity: number;
  @Prop({ required: true, min: 0 }) unitPrice: number;
}
const QuoteLineSchema = SchemaFactory.createForClass(QuoteLine);

export type CustomQuoteDocument = HydratedDocument<CustomQuote>;

/**
 * Versão de orçamento de um pedido personalizado.
 *
 * Cada revisão é um documento novo: o cliente precisa poder olhar o que
 * recebeu antes, e a loja precisa saber qual versão foi aceita. Reescrever o
 * orçamento no lugar apagaria a proposta que gerou a resposta.
 */
@Schema({ collection: 'customquotes', timestamps: true, toJSON: baseToJSON })
export class CustomQuote {
  @Prop({ type: Types.ObjectId, ref: 'CustomOrderRequest', required: true })
  requestId: Types.ObjectId;

  @Prop({ required: true, min: 1 })
  version: number;

  @Prop({ type: [QuoteLineSchema], default: [] })
  lines: QuoteLine[];

  /** Total em centavos, congelado quando a versão é publicada. */
  @Prop({ required: true, min: 0 })
  total: number;

  @Prop({ default: '', maxlength: 1000 })
  notes: string;

  @Prop({ required: true, enum: QUOTE_STATES, default: 'draft' })
  state: QuoteState;

  /** Até quando o preço vale. */
  @Prop({ type: Date, default: null })
  validUntil: Date | null;

  /** Hash do token de resposta; o token em claro só existe no link enviado. */
  @Prop({ default: '' })
  responseTokenHash: string;

  @Prop({ type: Date, default: null }) publishedAt: Date | null;
  @Prop({ type: Date, default: null }) decidedAt: Date | null;

  /** Pedido gerado a partir do orçamento. Único: converte uma vez só. */
  @Prop({ type: Types.ObjectId, ref: 'Order', default: null })
  convertedOrderId: Types.ObjectId | null;

  @Prop({ default: '', maxlength: 300 })
  decisionReason: string;
}

export const CustomQuoteSchema = SchemaFactory.createForClass(CustomQuote);
tenantScoped(CustomQuoteSchema, { indexTenantId: false });

CustomQuoteSchema.index(
  { tenantId: 1, requestId: 1, version: 1 },
  { unique: true, name: 'tenantId_1_requestId_1_version_1' },
);
CustomQuoteSchema.index({ tenantId: 1, state: 1, validUntil: 1 });
/** Um pedido nasce de um orçamento só — e um orçamento gera um pedido só. */
CustomQuoteSchema.index(
  { tenantId: 1, convertedOrderId: 1 },
  {
    unique: true,
    name: 'tenantId_1_convertedOrderId_1',
    partialFilterExpression: { convertedOrderId: { $type: 'objectId' } },
  },
);
