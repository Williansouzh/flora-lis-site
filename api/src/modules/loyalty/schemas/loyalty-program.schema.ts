import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';
import { tenantScoped } from 'src/common/tenant-scope.plugin';

/**
 * Como cupom e desconto automático de nível convivem.
 *
 * `best_of` (padrão) é a regra do varejo: vale o MAIOR dos dois, nunca a soma.
 * Existe como padrão porque o empilhamento silencioso (nível 20% + cupom 15% +
 * cashback) é o jeito mais rápido de vender abaixo do custo numa floricultura,
 * cuja margem bruta típica não passa de 50%. `cumulative` continua disponível
 * para quem quiser somar conscientemente — e ainda assim esbarra no teto de
 * `maxTotalDiscountPercent`.
 */
export const COUPON_STACKING_MODES = ['best_of', 'cumulative'] as const;
export type CouponStackingMode = (typeof COUPON_STACKING_MODES)[number];

/**
 * Um nível do programa. Os requisitos são conjuntivos ("e", não "ou"): o
 * cliente precisa cumprir TODOS para alcançar o nível. Requisito não desejado
 * fica em 0.
 */
@Schema({ _id: false })
export class LoyaltyTier {
  /** Identificador estável do nível — o nome pode ser reescrito pela loja. */
  @Prop({ required: true, trim: true })
  key: string;

  @Prop({ required: true, trim: true })
  name: string;

  @Prop({ required: true, min: 0, default: 0 })
  minOrders: number;

  /** Categorias distintas já compradas (o "jardim"). */
  @Prop({ required: true, min: 0, default: 0 })
  minFlowerKinds: number;

  /** Total gasto acumulado, em centavos. */
  @Prop({ required: true, min: 0, default: 0 })
  minSpent: number;

  /** Desconto automático do nível (0–50%). */
  @Prop({ required: true, min: 0, max: 50, default: 0 })
  discountPercent: number;

  @Prop({ required: true, default: false })
  freeShipping: boolean;
}
const LoyaltyTierSchema = SchemaFactory.createForClass(LoyaltyTier);

/** Cashback diferente por categoria (buquês 5%, eventos 0%…). */
@Schema({ _id: false })
export class CategoryCashback {
  @Prop({ required: true })
  categoryId: string;

  @Prop({ required: true, min: 0, max: 100 })
  percent: number;
}
const CategoryCashbackSchema = SchemaFactory.createForClass(CategoryCashback);

/** Pontos por avaliação, conforme o esforço do cliente. */
@Schema({ _id: false })
export class ReviewPoints {
  @Prop({ required: true, min: 0, default: 0 })
  ratingOnly: number;

  @Prop({ required: true, min: 0, default: 50 })
  withText: number;

  /** Texto acima de `longTextMinLength` caracteres. */
  @Prop({ required: true, min: 0, default: 100 })
  withLongText: number;

  @Prop({ required: true, min: 0, default: 150 })
  withPhoto: number;

  @Prop({ required: true, min: 0, default: 200 })
  withPhotoAndLongText: number;

  @Prop({ required: true, min: 1, default: 100 })
  longTextMinLength: number;
}
const ReviewPointsSchema = SchemaFactory.createForClass(ReviewPoints);

/**
 * Réguas de cupom automático. **Todo percentual nasce em 0 = desligado.**
 *
 * Cupom automático é a única parte do programa que dá desconto sem o cliente
 * pedir. Ligada por padrão, distribuiria margem em quem já ia comprar — por
 * isso cada gatilho é uma decisão explícita do lojista, com o número dele.
 */
@Schema({ _id: false })
export class CouponAutomation {
  /** Desconto no lembrete de pedido não pago. 0 = só o lembrete, sem cupom. */
  @Prop({ required: true, min: 0, max: 100, default: 0 })
  abandonedCartPercent: number;

  @Prop({ required: true, min: 1, max: 90, default: 3 })
  abandonedCartValidDays: number;

  /** Desconto para quem sumiu. 0 = não reativa por cupom. */
  @Prop({ required: true, min: 0, max: 100, default: 0 })
  winBackPercent: number;

  /** Dias sem comprar para o cliente virar alvo de reativação. */
  @Prop({ required: true, min: 15, max: 365, default: 60 })
  winBackAfterDays: number;

  @Prop({ required: true, min: 1, max: 90, default: 15 })
  winBackValidDays: number;

  /** Desconto no lembrete de data cadastrada. 0 = lembra sem cupom. */
  @Prop({ required: true, min: 0, max: 100, default: 0 })
  occasionPercent: number;

  /** Antecedência do lembrete de ocasião, em dias. */
  @Prop({ required: true, min: 1, max: 60, default: 7 })
  occasionReminderDays: number;

  @Prop({ required: true, min: 1, max: 90, default: 14 })
  occasionValidDays: number;
}
const CouponAutomationSchema = SchemaFactory.createForClass(CouponAutomation);

export type LoyaltyProgramDocument = HydratedDocument<LoyaltyProgram>;

/**
 * Configuração do programa de fidelidade — um documento por loja (singleton,
 * igual a Settings). Todo valor monetário está em CENTAVOS.
 *
 * O programa nasce DESLIGADO (`enabled: false`) mesmo em lojas existentes: a
 * migração cria o documento com os padrões, e nada acontece até o lojista
 * ligar. É o que torna a introdução segura no meio de uma base viva.
 */
@Schema({ collection: 'loyaltyprograms', timestamps: true, toJSON: baseToJSON })
export class LoyaltyProgram {
  @Prop({ required: true, default: false })
  enabled: boolean;

  /**
   * Exige aceite explícito do cliente antes de acumular qualquer coisa.
   * Ligado por padrão: o programa registra histórico de OCASIÃO (aniversário,
   * casamento, funeral) e isso é dado pessoal sensível sob a LGPD — participar
   * precisa ser um ato do titular, nunca um efeito colateral de comprar.
   */
  @Prop({ required: true, default: true })
  requireOptIn: boolean;

  // ——— Pontos ———

  /** Pontos ganhos por real gasto (mercadoria, sem frete nem taxa). */
  @Prop({ required: true, min: 0, default: 1 })
  pointsPerBrl: number;

  /** Quanto vale 1 ponto no resgate, em centavos. 1 = 100 pts → R$ 1,00. */
  @Prop({ required: true, min: 0, default: 1 })
  pointCentsValue: number;

  /** Mínimo de pontos para resgatar. */
  @Prop({ required: true, min: 0, default: 500 })
  pointsMinRedemption: number;

  /** Validade dos pontos, em dias. 0 = não expiram. */
  @Prop({ required: true, min: 0, default: 365 })
  pointsExpiryDays: number;

  @Prop({ type: ReviewPointsSchema, default: () => ({}) })
  reviewPoints: ReviewPoints;

  /** Pontos para quem indica, creditados quando o indicado compra. */
  @Prop({ required: true, min: 0, default: 300 })
  referralPoints: number;

  /** Desconto percentual na primeira compra de quem foi indicado. */
  @Prop({ required: true, min: 0, max: 100, default: 10 })
  referralInviteePercent: number;

  // ——— Cashback ———

  /** Percentual padrão de cashback sobre a mercadoria. */
  @Prop({ required: true, min: 0, max: 100, default: 5 })
  cashbackPercent: number;

  @Prop({ type: [CategoryCashbackSchema], default: [] })
  cashbackByCategory: CategoryCashback[];

  /** Saldo mínimo (centavos) para poder usar cashback. */
  @Prop({ required: true, min: 0, default: 1000 })
  cashbackMinRedemption: number;

  /** Validade do cashback, em dias. 0 = não expira. */
  @Prop({ required: true, min: 0, default: 90 })
  cashbackExpiryDays: number;

  // ——— Empilhamento (o teto que protege a margem) ———

  @Prop({
    required: true,
    enum: COUPON_STACKING_MODES,
    default: 'best_of',
  })
  couponStackingMode: CouponStackingMode;

  /** Teto de desconto sobre a mercadoria (nível + cupom), em %. */
  @Prop({ required: true, min: 0, max: 100, default: 30 })
  maxTotalDiscountPercent: number;

  /**
   * Quanto do valor a pagar pode ser quitado com cashback, em %.
   * Menor que 100 de propósito: cashback que zera o pedido gera cobrança de
   * R$ 0,00 no gateway (Pix inválido) e destrói o fluxo de caixa da loja.
   */
  @Prop({ required: true, min: 1, max: 100, default: 50 })
  maxCashbackPercentOfOrder: number;

  /** Permite usar cashback no mesmo pedido em que há cupom. */
  @Prop({ required: true, default: true })
  allowCashbackWithCoupon: boolean;

  // ——— Cupons automáticos ———

  @Prop({ type: CouponAutomationSchema, default: () => ({}) })
  automation: CouponAutomation;

  // ——— Níveis ———

  @Prop({ type: [LoyaltyTierSchema], default: [] })
  tiers: LoyaltyTier[];
}

export const LoyaltyProgramSchema =
  SchemaFactory.createForClass(LoyaltyProgram);
// O índice único por tenant já cobre `tenantId` — não criar o simples também.
tenantScoped(LoyaltyProgramSchema, { indexTenantId: false });
LoyaltyProgramSchema.index({ tenantId: 1 }, { unique: true });
