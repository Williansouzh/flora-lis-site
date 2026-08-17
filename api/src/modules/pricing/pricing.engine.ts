import {
  PRICING_VERSION,
  type PriceAdjustment,
  type PriceLineInput,
  type PriceQuote,
  type PriceQuoteInput,
  type PromotionPolicy,
} from './pricing.contracts';

export class PricingInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PricingInputError';
  }
}

/** Calcula uma quote em centavos usando somente funções puras. */
export function quotePrice(input: PriceQuoteInput): PriceQuote {
  assertUnique(input.lines.map((line) => line.lineId.trim()), 'lineId');
  assertUnique(
    (input.promotions ?? []).map((promotion) => promotion.id.trim()),
    'promotion.id',
  );

  const lines = input.lines.map(normalizeLine);
  const shippingSubtotal = cents(input.shippingAmount ?? 0, 'shippingAmount');
  const merchandiseSubtotal = lines.reduce(
    (sum, line) => safeAdd(sum, line.listTotal),
    0,
  );
  const merchandiseBaseTotal = lines.reduce(
    (sum, line) => safeAdd(sum, line.unitTotal),
    0,
  );
  const adjustments: PriceAdjustment[] = lines.flatMap((line) => {
    const amount = line.listTotal - line.unitTotal;
    return amount > 0
      ? [
          {
            id: `catalog:${line.lineId}`,
            source: 'catalog' as const,
            sourceId: line.productId,
            label: 'Preço promocional do produto',
            kind: 'catalog_discount' as const,
            target: 'merchandise' as const,
            amount,
            priority: Number.MAX_SAFE_INTEGER,
            lineId: line.lineId,
          },
        ]
      : [];
  });

  let merchandiseTotal = merchandiseBaseTotal;
  let shippingTotal = shippingSubtotal;
  const promotions = selectPolicies(
    input.promotions ?? [],
    merchandiseBaseTotal,
  );

  for (const policy of promotions) {
    const adjustment = adjustmentFor(policy, merchandiseTotal, shippingTotal);
    adjustments.push(adjustment);
    if (adjustment.target === 'merchandise') {
      merchandiseTotal -= adjustment.amount;
    } else {
      shippingTotal -= adjustment.amount;
    }
  }

  const merchandiseDiscount = merchandiseSubtotal - merchandiseTotal;
  const shippingDiscount = shippingSubtotal - shippingTotal;
  return {
    pricingVersion: PRICING_VERSION,
    currency: 'BRL',
    lines,
    adjustments,
    merchandiseSubtotal,
    merchandiseDiscount,
    merchandiseTotal,
    shippingSubtotal,
    shippingDiscount,
    shippingTotal,
    total: safeAdd(merchandiseTotal, shippingTotal),
  };
}

function normalizeLine(line: PriceLineInput) {
  if (!line.lineId.trim()) throw new PricingInputError('lineId é obrigatório.');
  if (!line.productId.trim()) {
    throw new PricingInputError('productId é obrigatório.');
  }
  const quantity = positiveInteger(line.quantity, 'quantity');
  const listUnitPrice = cents(line.listUnitPrice, 'listUnitPrice');
  const unitPrice = cents(line.unitPrice, 'unitPrice');
  if (unitPrice > listUnitPrice) {
    throw new PricingInputError(
      'unitPrice não pode exceder listUnitPrice no contrato v1.',
    );
  }
  return {
    ...line,
    lineId: line.lineId.trim(),
    productId: line.productId.trim(),
    variantId: line.variantId?.trim() || null,
    quantity,
    listUnitPrice,
    unitPrice,
    listTotal: safeMultiply(listUnitPrice, quantity),
    unitTotal: safeMultiply(unitPrice, quantity),
  };
}

function selectPolicies(
  policies: PromotionPolicy[],
  merchandiseBaseTotal: number,
): PromotionPolicy[] {
  policies.forEach(validatePolicy);
  const eligible = policies
    .filter((policy) => policy.conditions.every((condition) => {
      if (condition.type !== 'minimum_merchandise_total') return false;
      return merchandiseBaseTotal >= cents(condition.amount, 'condition.amount');
    }))
    .sort(comparePolicy);

  const exclusive = eligible.find(
    (policy) => policy.combinability === 'exclusive',
  );
  return exclusive ? [exclusive] : eligible;
}

function comparePolicy(a: PromotionPolicy, b: PromotionPolicy): number {
  if (a.priority !== b.priority) return a.priority > b.priority ? -1 : 1;
  if (a.id === b.id) return 0;
  return a.id < b.id ? -1 : 1;
}

function validatePolicy(policy: PromotionPolicy): void {
  if (!policy.id.trim()) throw new PricingInputError('promotion.id é obrigatório.');
  if (!policy.sourceId.trim()) {
    throw new PricingInputError('promotion.sourceId é obrigatório.');
  }
  integer(policy.priority, 'promotion.priority');
  for (const condition of policy.conditions) {
    if (condition.type !== 'minimum_merchandise_total') {
      throw new PricingInputError('Condição de promoção desconhecida.');
    }
    cents(condition.amount, 'condition.amount');
  }
  if (policy.action.type === 'fixed_discount') {
    cents(policy.action.amount, 'promotion.action.amount');
  } else if (policy.action.type === 'percentage_discount') {
    const basisPoints = integer(
      policy.action.basisPoints,
      'promotion.action.basisPoints',
    );
    if (basisPoints < 0 || basisPoints > 10_000) {
      throw new PricingInputError('basisPoints deve estar entre 0 e 10000.');
    }
  } else if (policy.action.type !== 'free_shipping') {
    throw new PricingInputError('Ação de promoção desconhecida.');
  }
}

function adjustmentFor(
  policy: PromotionPolicy,
  merchandiseTotal: number,
  shippingTotal: number,
): PriceAdjustment {
  const common = {
    id: `promotion:${policy.id}`,
    source: policy.source,
    sourceId: policy.sourceId,
    label: policy.label,
    priority: integer(policy.priority, 'promotion.priority'),
    lineId: null,
  };
  if (policy.action.type === 'free_shipping') {
    return {
      ...common,
      kind: 'free_shipping',
      target: 'shipping',
      amount: shippingTotal,
    };
  }
  if (policy.action.type === 'fixed_discount') {
    return {
      ...common,
      kind: 'fixed_discount',
      target: 'merchandise',
      amount: Math.min(
        cents(policy.action.amount, 'promotion.action.amount'),
        merchandiseTotal,
      ),
    };
  }
  const basisPoints = policy.action.basisPoints;
  return {
    ...common,
    kind: 'percentage_discount',
    target: 'merchandise',
    amount: Math.min(
      merchandiseTotal,
      percentOf(merchandiseTotal, basisPoints),
    ),
  };
}

function percentOf(amount: number, basisPoints: number): number {
  const whole = Math.floor(amount / 10_000) * basisPoints;
  const remainder = Math.round(((amount % 10_000) * basisPoints) / 10_000);
  return safeAdd(whole, remainder);
}

function assertUnique(values: string[], field: string): void {
  if (new Set(values).size !== values.length) {
    throw new PricingInputError(`${field} deve ser único na quote.`);
  }
}

function cents(value: number, field: string): number {
  const normalized = integer(value, field);
  if (normalized < 0) {
    throw new PricingInputError(`${field} não pode ser negativo.`);
  }
  return normalized;
}

function positiveInteger(value: number, field: string): number {
  const normalized = integer(value, field);
  if (normalized <= 0) {
    throw new PricingInputError(`${field} deve ser maior que zero.`);
  }
  return normalized;
}

function integer(value: number, field: string): number {
  if (!Number.isSafeInteger(value)) {
    throw new PricingInputError(`${field} deve ser um inteiro seguro.`);
  }
  return value;
}

function safeMultiply(left: number, right: number): number {
  const result = left * right;
  if (!Number.isSafeInteger(result)) {
    throw new PricingInputError('Total monetário excede o limite seguro.');
  }
  return result;
}

function safeAdd(left: number, right: number): number {
  const result = left + right;
  if (!Number.isSafeInteger(result)) {
    throw new PricingInputError('Total monetário excede o limite seguro.');
  }
  return result;
}
