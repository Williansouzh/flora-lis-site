import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';
import { tenantScoped } from 'src/common/tenant-scope.plugin';

/**
 * Ocasião da compra, confirmada por quem recebeu.
 *
 * É o campo que transforma a avaliação em prova social útil numa floricultura:
 * quem procura flores para um velório não se convence lendo elogios de quem
 * comprou para um pedido de namoro. Alinhado com as ocasiões do CRM
 * (`CustomerReminder.occasion`), acrescido das que só aparecem no pós-venda.
 */
export const REVIEW_OCCASIONS = [
  'aniversario',
  'namoro',
  'casamento',
  'maes',
  'nascimento',
  'formatura',
  'agradecimento',
  'luto',
  'corporativo',
  'outra',
] as const;
export type ReviewOccasion = (typeof REVIEW_OCCASIONS)[number];

export const REVIEW_OCCASION_LABELS: Record<ReviewOccasion, string> = {
  aniversario: 'Aniversário',
  namoro: 'Namoro',
  casamento: 'Casamento',
  maes: 'Dia das Mães',
  nascimento: 'Nascimento',
  formatura: 'Formatura',
  agradecimento: 'Agradecimento',
  luto: 'Homenagem',
  corporativo: 'Corporativo',
  outra: 'Outra ocasião',
};

export type ReviewDocument = HydratedDocument<Review>;

@Schema({
  collection: 'reviews',
  timestamps: { createdAt: true, updatedAt: false },
  toJSON: baseToJSON,
})
export class Review {
  @Prop({ required: true, index: true })
  productId: string;

  /**
   * Pedido que originou a avaliação — a **compra verificada**.
   *
   * Vazio apenas nas avaliações anteriores ao programa de fidelidade, que a
   * migração preservou. Toda avaliação nova exige pedido entregue: sem esse
   * vínculo, pagar pontos por avaliação é pagar por texto que qualquer um pode
   * escrever, quantas vezes quiser.
   */
  @Prop({ default: '', index: true })
  orderId: string;

  @Prop({ required: true })
  customerName: string;

  /** Chave da carteira que recebe os pontos. Nunca exibido na vitrine. */
  @Prop({ default: '', lowercase: true, trim: true })
  customerEmail: string;

  @Prop({ min: 1, max: 5, required: true })
  rating: number;

  @Prop({ default: '' })
  text: string;

  /** URL de uma foto opcional (upload via S3 ou link). */
  @Prop({ default: null, type: String })
  photoUrl: string | null;

  @Prop({ enum: [...REVIEW_OCCASIONS, ''], default: '' })
  occasion: ReviewOccasion | '';

  /** Pontos creditados na aprovação. 0 = ainda não creditado. */
  @Prop({ required: true, min: 0, default: 0 })
  pointsAwarded: number;

  @Prop({ default: false, index: true })
  isApproved: boolean;

  /** Resposta pública da loja. */
  @Prop({ default: '', maxlength: 1000 })
  adminReply: string;

  /** Fixada no topo da lista do produto. */
  @Prop({ default: false })
  isPinned: boolean;

  createdAt: Date;
}

export const ReviewSchema = SchemaFactory.createForClass(Review);
tenantScoped(ReviewSchema);
ReviewSchema.index({ productId: 1, isApproved: 1 });
// Filtro "quem comprou pelo mesmo motivo que eu".
ReviewSchema.index({ tenantId: 1, productId: 1, occasion: 1 });
// Uma avaliação por produto POR PEDIDO: a barreira contra farmar pontos
// reenviando o mesmo texto. Não retroage às antigas (orderId vazio).
ReviewSchema.index(
  { tenantId: 1, orderId: 1, productId: 1 },
  { unique: true, partialFilterExpression: { orderId: { $gt: '' } } },
);
