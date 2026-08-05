import type { CouponStackingMode } from './schemas/loyalty-program.schema';

/**
 * Política de empilhamento de descontos — funções PURAS, sem Mongo e sem Nest.
 *
 * Esta é a peça que decide quanto a loja abre mão em UM pedido. Ela existe
 * separada do checkout por dois motivos: é a única regra do módulo que precisa
 * ser lida por quem não é da engenharia (o lojista pergunta "cupom soma com
 * nível?"), e é a única que, errada, vende abaixo do custo em silêncio.
 *
 * Ordem de aplicação (fixa, não configurável):
 *
 *   1. preço do item        — promoções de produto já vêm embutidas
 *   2. desconto de MERCADORIA — nível e cupom, combinados por `stackingMode`
 *      e limitados por `maxTotalDiscountPercent`
 *   3. frete                — zerado se o nível OU o cupom derem frete grátis
 *   4. cashback             — sobre o valor a pagar já descontado
 *
 * A distinção do passo 4 é deliberada: **cashback não é desconto, é meio de
 * pagamento.** É saldo que o cliente já conquistou e que a loja já reconheceu
 * como passivo. Por isso ele não entra no teto de desconto — entra no seu
 * próprio limite (`maxCashbackPercentOfOrder`), que existe para o pedido nunca
 * chegar a R$ 0,00 (Pix de valor zero é cobrança inválida) e para a loja não
 * ficar um mês inteiro sem entrada de caixa.
 */

export interface DiscountPolicy {
  stackingMode: CouponStackingMode;
  /** Teto de desconto sobre a mercadoria (nível + cupom), em %. */
  maxTotalDiscountPercent: number;
  /** Teto de quanto do valor a pagar pode ser quitado com cashback, em %. */
  maxCashbackPercentOfOrder: number;
  allowCashbackWithCoupon: boolean;
  /** Saldo mínimo de cashback para poder resgatar, em centavos. */
  cashbackMinRedemption: number;
}

export interface DiscountInput {
  /** Mercadoria em centavos, com as promoções de produto já aplicadas. */
  merchandiseTotal: number;
  deliveryFee: number;
  giftCardFee: number;
  /** Desconto do cupom já calculado pelo CouponsService, em centavos. */
  couponDiscount: number;
  couponFreeShipping: boolean;
  /** Desconto automático do nível do cliente, em %. */
  tierDiscountPercent: number;
  tierFreeShipping: boolean;
  /** Cashback que o cliente PEDIU para usar, em centavos. */
  requestedCashback: number;
  /** Saldo disponível na carteira, em centavos. */
  availableCashback: number;
}

/** Por que um benefício não foi aplicado (ou foi aplicado parcialmente). */
export const POLICY_NOTES = {
  couponBeatsTier: 'coupon_beats_tier',
  tierBeatsCoupon: 'tier_beats_coupon',
  discountCapped: 'discount_capped',
  cashbackBlockedByCoupon: 'cashback_blocked_by_coupon',
  cashbackBelowMinimum: 'cashback_below_minimum',
  cashbackCapped: 'cashback_capped',
} as const;
export type PolicyNote = (typeof POLICY_NOTES)[keyof typeof POLICY_NOTES];

export interface DiscountBreakdown {
  /** Desconto do nível efetivamente aplicado, em centavos. */
  tierDiscount: number;
  /** Desconto do cupom efetivamente aplicado, em centavos. */
  couponDiscount: number;
  /** Soma dos dois acima, após `stackingMode` e teto. */
  merchandiseDiscount: number;
  deliveryFee: number;
  cashbackUsed: number;
  /** Valor final a cobrar, em centavos. Nunca negativo. */
  grandTotal: number;
  notes: PolicyNote[];
}

/**
 * Resolve TODOS os benefícios de um pedido de uma vez. Determinística: os
 * mesmos números entram, os mesmos saem — é o que permite o checkout recalcular
 * server-side e a vitrine pré-visualizar sem divergir.
 */
export function resolveDiscounts(
  input: DiscountInput,
  policy: DiscountPolicy,
): DiscountBreakdown {
  const notes: PolicyNote[] = [];
  const merchandise = Math.max(0, Math.round(input.merchandiseTotal));

  const rawTier = Math.round(
    (merchandise * clampPercent(input.tierDiscountPercent)) / 100,
  );
  const rawCoupon = Math.max(0, Math.min(Math.round(input.couponDiscount), merchandise));

  let tierDiscount = rawTier;
  let couponDiscount = rawCoupon;

  if (policy.stackingMode === 'best_of' && rawTier > 0 && rawCoupon > 0) {
    // Vale o maior, nunca a soma. Empate entrega o cupom: foi uma escolha
    // explícita do cliente e some da tela se for silenciosamente ignorado.
    if (rawCoupon >= rawTier) {
      tierDiscount = 0;
      notes.push(POLICY_NOTES.couponBeatsTier);
    } else {
      couponDiscount = 0;
      notes.push(POLICY_NOTES.tierBeatsCoupon);
    }
  }

  // Teto duro sobre a mercadoria. Corta primeiro o desconto automático do
  // nível — o cupom o cliente escolheu, e ver "cupom aplicado pela metade" é
  // pior do que receber um pouco menos do benefício implícito.
  const cap = Math.round((merchandise * clampPercent(policy.maxTotalDiscountPercent)) / 100);
  if (tierDiscount + couponDiscount > cap) {
    notes.push(POLICY_NOTES.discountCapped);
    couponDiscount = Math.min(couponDiscount, cap);
    tierDiscount = Math.max(0, cap - couponDiscount);
  }

  const merchandiseDiscount = tierDiscount + couponDiscount;
  const freeShipping = input.couponFreeShipping || input.tierFreeShipping;
  const deliveryFee = freeShipping ? 0 : Math.max(0, Math.round(input.deliveryFee));
  const payable =
    merchandise -
    merchandiseDiscount +
    Math.max(0, Math.round(input.giftCardFee)) +
    deliveryFee;

  const cashbackUsed = resolveCashback(input, policy, payable, couponDiscount > 0, notes);

  return {
    tierDiscount,
    couponDiscount,
    merchandiseDiscount,
    deliveryFee,
    cashbackUsed,
    grandTotal: Math.max(0, payable - cashbackUsed),
    notes,
  };
}

function resolveCashback(
  input: DiscountInput,
  policy: DiscountPolicy,
  payable: number,
  couponApplied: boolean,
  notes: PolicyNote[],
): number {
  const requested = Math.max(0, Math.round(input.requestedCashback));
  if (requested === 0) return 0;

  if (couponApplied && !policy.allowCashbackWithCoupon) {
    notes.push(POLICY_NOTES.cashbackBlockedByCoupon);
    return 0;
  }

  const available = Math.max(0, Math.round(input.availableCashback));
  if (available < policy.cashbackMinRedemption) {
    notes.push(POLICY_NOTES.cashbackBelowMinimum);
    return 0;
  }

  const orderCap = Math.floor(
    (payable * clampPercent(policy.maxCashbackPercentOfOrder)) / 100,
  );
  const used = Math.min(requested, available, orderCap);
  if (used < requested) notes.push(POLICY_NOTES.cashbackCapped);
  return Math.max(0, used);
}

/**
 * Quanto de cashback o pedido GERA. Incide só sobre a mercadoria efetivamente
 * paga em dinheiro: frete e taxa de cartão não são margem, e a parte quitada
 * com cashback não pode gerar cashback de novo (senão o saldo vira perpétuo).
 */
export function cashbackEarnedFor(
  merchandiseTotal: number,
  merchandiseDiscount: number,
  cashbackUsed: number,
  percent: number,
): number {
  const base = Math.max(
    0,
    Math.round(merchandiseTotal) -
      Math.round(merchandiseDiscount) -
      Math.round(cashbackUsed),
  );
  return Math.round((base * clampPercent(percent)) / 100);
}

/**
 * Pontos gerados pelo pedido. Mesma base do cashback, pela mesma razão.
 * `multiplier` cobre a compra em ocasião cadastrada (2x no prompt original).
 */
export function pointsEarnedFor(
  merchandiseTotal: number,
  merchandiseDiscount: number,
  cashbackUsed: number,
  pointsPerBrl: number,
  multiplier = 1,
): number {
  const base = Math.max(
    0,
    Math.round(merchandiseTotal) -
      Math.round(merchandiseDiscount) -
      Math.round(cashbackUsed),
  );
  return Math.floor((base / 100) * Math.max(0, pointsPerBrl) * Math.max(0, multiplier));
}

export interface EarnItem {
  /** Categoria do produto — decide o percentual de cashback aplicável. */
  categoryId: string;
  /** Valor do item em centavos, antes das deduções do pedido. */
  amount: number;
}

/**
 * Rateia uma dedução do pedido (desconto + cashback usado) entre os itens,
 * proporcionalmente ao valor de cada um.
 *
 * Existe porque o cashback pode ter percentual por categoria: sem rateio, um
 * pedido com um buquê (5%) e um vaso (0%) creditaria como se o desconto
 * tivesse saído todo de um dos dois. A sobra da divisão inteira vai para o
 * maior item, de modo que a soma dos líquidos bata EXATAMENTE com o total —
 * centavo perdido em rateio é centavo que some do passivo da loja.
 */
export function prorateDeduction(
  items: EarnItem[],
  deduction: number,
): EarnItem[] {
  const total = items.reduce((sum, item) => sum + Math.max(0, item.amount), 0);
  const toDeduct = Math.max(0, Math.min(Math.round(deduction), total));
  if (items.length === 0) return [];
  if (toDeduct === 0 || total === 0) {
    return items.map((item) => ({ ...item, amount: Math.max(0, item.amount) }));
  }

  let distributed = 0;
  const net = items.map((item) => {
    const share = Math.floor((Math.max(0, item.amount) * toDeduct) / total);
    distributed += share;
    return { categoryId: item.categoryId, amount: Math.max(0, item.amount) - share };
  });

  let remainder = toDeduct - distributed;
  // A sobra sai dos itens maiores primeiro, um centavo por vez, sem nunca
  // deixar um líquido negativo.
  const order = net
    .map((item, index) => ({ index, amount: item.amount }))
    .sort((a, b) => b.amount - a.amount);
  for (const { index } of order) {
    if (remainder <= 0) break;
    const take = Math.min(remainder, net[index].amount);
    net[index].amount -= take;
    remainder -= take;
  }
  return net;
}

/** Valor em centavos de um resgate de pontos, respeitando o mínimo. */
export function pointsRedemptionValue(
  points: number,
  pointCentsValue: number,
  minRedemption: number,
): number {
  if (points < minRedemption) return 0;
  return Math.max(0, Math.floor(points * Math.max(0, pointCentsValue)));
}

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, value));
}
