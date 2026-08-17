export const PRICING_VERSION = 'price-quote/v1' as const;

export const PRICE_ADJUSTMENT_KINDS = [
  'catalog_discount',
  'percentage_discount',
  'fixed_discount',
  'free_shipping',
] as const;
export type PriceAdjustmentKind = (typeof PRICE_ADJUSTMENT_KINDS)[number];

export const PROMOTION_SOURCES = [
  'coupon',
  'loyalty',
  'manual',
] as const;
export type PromotionSource = (typeof PROMOTION_SOURCES)[number];

export const PROMOTION_COMBINABILITY = ['stackable', 'exclusive'] as const;
export type PromotionCombinability =
  (typeof PROMOTION_COMBINABILITY)[number];

export interface PriceLineInput {
  /** Identidade estável dentro da quote, normalmente o item do carrinho. */
  lineId: string;
  productId: string;
  variantId: string | null;
  quantity: number;
  /** Preço de lista unitário, em centavos. */
  listUnitPrice: number;
  /** Preço corrente unitário antes das promoções de pedido, em centavos. */
  unitPrice: number;
}

export interface PriceQuoteLine extends PriceLineInput {
  listTotal: number;
  unitTotal: number;
}

/**
 * Condições deliberadamente fechadas. Novos tipos exigem mudança de código e
 * testes; não existe expressão, script ou JSON arbitrário executado em runtime.
 */
export type PromotionCondition = {
  type: 'minimum_merchandise_total';
  amount: number;
};

export type PromotionAction =
  | { type: 'percentage_discount'; basisPoints: number }
  | { type: 'fixed_discount'; amount: number }
  | { type: 'free_shipping' };

export interface PromotionPolicy {
  id: string;
  source: PromotionSource;
  sourceId: string;
  label: string;
  /** Maior prioridade é aplicada primeiro. Empate é resolvido pelo `id`. */
  priority: number;
  /** Uma política exclusiva elimina todas as demais políticas elegíveis. */
  combinability: PromotionCombinability;
  conditions: PromotionCondition[];
  action: PromotionAction;
}

export interface PriceAdjustment {
  /** Determinístico para permitir replay e comparação de snapshots. */
  id: string;
  source: 'catalog' | PromotionSource;
  sourceId: string;
  label: string;
  kind: PriceAdjustmentKind;
  target: 'merchandise' | 'shipping';
  /** Benefício concedido, sempre positivo e em centavos. */
  amount: number;
  priority: number;
  lineId: string | null;
}

export interface PriceQuoteInput {
  lines: PriceLineInput[];
  shippingAmount?: number;
  promotions?: PromotionPolicy[];
}

/**
 * Snapshot explicável. Não contém relógio, random ID ou documento Mongo para
 * que a mesma entrada gere exatamente a mesma saída.
 */
export interface PriceQuote {
  pricingVersion: typeof PRICING_VERSION;
  currency: 'BRL';
  lines: PriceQuoteLine[];
  adjustments: PriceAdjustment[];
  merchandiseSubtotal: number;
  merchandiseDiscount: number;
  merchandiseTotal: number;
  shippingSubtotal: number;
  shippingDiscount: number;
  shippingTotal: number;
  total: number;
}
