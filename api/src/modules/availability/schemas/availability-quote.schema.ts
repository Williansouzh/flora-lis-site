import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';
import { tenantScoped } from 'src/common/tenant-scope.plugin';
import { AVAILABILITY_REASONS, AvailabilityReason } from '../availability.evaluator';

@Schema({ _id: false })
export class QuoteShortage {
  @Prop({ required: true }) inventoryItemId: string;
  @Prop({ required: true }) needed: number;
  @Prop({ required: true }) have: number;
}
const QuoteShortageSchema = SchemaFactory.createForClass(QuoteShortage);

export type AvailabilityQuoteDocument = HydratedDocument<AvailabilityQuote>;

/**
 * Cotação de disponibilidade (D-013). É leitura registrada, **não reserva**:
 * o estoque continua livre para quem fechar o pedido primeiro.
 *
 * Guarda a versão da receita usada para que uma resposta antiga seja
 * reconhecível como antiga — receita republicada muda o que é possível
 * produzir, e uma cotação sem essa marca envelheceria em silêncio.
 */
@Schema({
  collection: 'availabilityquotes',
  timestamps: true,
  toJSON: baseToJSON,
})
export class AvailabilityQuote {
  @Prop({ required: true, default: 'availability-quote/v1' })
  contractVersion: 'availability-quote/v1';

  @Prop({ required: true })
  variantId: string;

  @Prop({ required: true, min: 1 })
  quantity: number;

  @Prop({ required: true })
  targetDate: string;

  /** Versão da composição avaliada; null em variant simples. */
  @Prop({ type: String, default: null })
  compositionVersionId: string | null;

  @Prop({ required: true })
  available: boolean;

  @Prop({ required: true, min: 0 })
  maxQuantity: number;

  @Prop({ type: [QuoteShortageSchema], default: [] })
  shortages: QuoteShortage[];

  @Prop({ type: [String], enum: AVAILABILITY_REASONS, default: [] })
  reasons: AvailabilityReason[];

  @Prop({ type: Date, required: true })
  expiresAt: Date;
}

export const AvailabilityQuoteSchema =
  SchemaFactory.createForClass(AvailabilityQuote);
tenantScoped(AvailabilityQuoteSchema, { indexTenantId: false });

AvailabilityQuoteSchema.index({ tenantId: 1, variantId: 1, createdAt: -1 });
/** Cotação é descartável: some sozinha em uma hora. */
AvailabilityQuoteSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 3600 });
