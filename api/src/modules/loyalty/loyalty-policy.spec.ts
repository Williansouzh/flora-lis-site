import {
  cashbackEarnedFor,
  pointsEarnedFor,
  pointsRedemptionValue,
  POLICY_NOTES,
  prorateDeduction,
  resolveDiscounts,
  type DiscountInput,
  type DiscountPolicy,
} from './loyalty-policy';

const policy: DiscountPolicy = {
  stackingMode: 'best_of',
  maxTotalDiscountPercent: 30,
  maxCashbackPercentOfOrder: 50,
  allowCashbackWithCoupon: true,
  cashbackMinRedemption: 1000,
};

const input: DiscountInput = {
  merchandiseTotal: 20_000, // R$ 200,00
  deliveryFee: 1500,
  giftCardFee: 0,
  couponDiscount: 0,
  couponFreeShipping: false,
  tierDiscountPercent: 0,
  tierFreeShipping: false,
  requestedCashback: 0,
  availableCashback: 0,
};

describe('resolveDiscounts', () => {
  it('sem benefício algum, cobra mercadoria + frete', () => {
    const result = resolveDiscounts(input, policy);
    expect(result.grandTotal).toBe(21_500);
    expect(result.notes).toEqual([]);
  });

  it('best_of entrega o maior desconto, nunca a soma', () => {
    const result = resolveDiscounts(
      { ...input, tierDiscountPercent: 15, couponDiscount: 2000 },
      policy,
    );
    // Nível = R$ 30,00 > cupom = R$ 20,00 → vale o nível, cupom zera.
    expect(result.tierDiscount).toBe(3000);
    expect(result.couponDiscount).toBe(0);
    expect(result.merchandiseDiscount).toBe(3000);
    expect(result.notes).toContain(POLICY_NOTES.tierBeatsCoupon);
  });

  it('no empate, o cupom escolhido pelo cliente prevalece', () => {
    const result = resolveDiscounts(
      { ...input, tierDiscountPercent: 10, couponDiscount: 2000 },
      policy,
    );
    expect(result.couponDiscount).toBe(2000);
    expect(result.tierDiscount).toBe(0);
    expect(result.notes).toContain(POLICY_NOTES.couponBeatsTier);
  });

  it('cumulative soma os dois, mas respeita o teto de desconto', () => {
    const result = resolveDiscounts(
      { ...input, tierDiscountPercent: 20, couponDiscount: 4000 },
      { ...policy, stackingMode: 'cumulative' },
    );
    // 20% (R$ 40) + cupom R$ 40 = R$ 80 → teto de 30% corta em R$ 60.
    expect(result.merchandiseDiscount).toBe(6000);
    // O corte sai do nível, não do cupom.
    expect(result.couponDiscount).toBe(4000);
    expect(result.tierDiscount).toBe(2000);
    expect(result.notes).toContain(POLICY_NOTES.discountCapped);
  });

  it('teto corta mesmo quando só o cupom já o estoura', () => {
    const result = resolveDiscounts({ ...input, couponDiscount: 12_000 }, policy);
    expect(result.merchandiseDiscount).toBe(6000);
    expect(result.grandTotal).toBe(15_500);
  });

  it('frete grátis do nível zera a entrega', () => {
    const result = resolveDiscounts({ ...input, tierFreeShipping: true }, policy);
    expect(result.deliveryFee).toBe(0);
    expect(result.grandTotal).toBe(20_000);
  });

  it('cashback é limitado ao percentual máximo do pedido', () => {
    const result = resolveDiscounts(
      { ...input, requestedCashback: 20_000, availableCashback: 20_000 },
      policy,
    );
    // A pagar = R$ 215,00; teto de 50% = R$ 107,50.
    expect(result.cashbackUsed).toBe(10_750);
    expect(result.grandTotal).toBe(10_750);
    expect(result.notes).toContain(POLICY_NOTES.cashbackCapped);
  });

  it('com o teto padrão, saldo enorme não zera o pedido', () => {
    const result = resolveDiscounts(
      {
        ...input,
        requestedCashback: 1_000_000,
        availableCashback: 1_000_000,
      },
      policy,
    );
    // Sobra sempre metade para entrar em caixa — Pix de R$ 0,00 é inválido.
    expect(result.grandTotal).toBe(10_750);
  });

  it('a loja pode abrir mão do teto e deixar o saldo cobrir tudo', () => {
    const result = resolveDiscounts(
      {
        ...input,
        requestedCashback: 1_000_000,
        availableCashback: 1_000_000,
      },
      { ...policy, maxCashbackPercentOfOrder: 100 },
    );
    expect(result.cashbackUsed).toBe(21_500);
    expect(result.grandTotal).toBe(0);
  });

  it('saldo abaixo do mínimo não é resgatável', () => {
    const result = resolveDiscounts(
      { ...input, requestedCashback: 500, availableCashback: 500 },
      policy,
    );
    expect(result.cashbackUsed).toBe(0);
    expect(result.notes).toContain(POLICY_NOTES.cashbackBelowMinimum);
  });

  it('bloqueia cashback junto de cupom quando a loja não permite', () => {
    const result = resolveDiscounts(
      {
        ...input,
        couponDiscount: 2000,
        requestedCashback: 5000,
        availableCashback: 5000,
      },
      { ...policy, allowCashbackWithCoupon: false },
    );
    expect(result.cashbackUsed).toBe(0);
    expect(result.notes).toContain(POLICY_NOTES.cashbackBlockedByCoupon);
  });

  it('cashback continua liberado se o cupom perdeu para o nível', () => {
    const result = resolveDiscounts(
      {
        ...input,
        tierDiscountPercent: 15,
        couponDiscount: 1000,
        requestedCashback: 2000,
        availableCashback: 5000,
      },
      { ...policy, allowCashbackWithCoupon: false },
    );
    expect(result.couponDiscount).toBe(0);
    expect(result.cashbackUsed).toBe(2000);
  });

  it('ignora entradas absurdas em vez de gerar total negativo', () => {
    const result = resolveDiscounts(
      {
        ...input,
        merchandiseTotal: -5000,
        tierDiscountPercent: 999,
        couponDiscount: -100,
        deliveryFee: -1,
      },
      policy,
    );
    expect(result.grandTotal).toBe(0);
    expect(result.merchandiseDiscount).toBe(0);
  });
});

describe('acúmulo', () => {
  it('cashback incide só sobre o que foi pago em dinheiro', () => {
    // R$ 200 de mercadoria, R$ 30 de desconto, R$ 50 pagos com saldo.
    expect(cashbackEarnedFor(20_000, 3000, 5000, 5)).toBe(600);
  });

  it('não gera cashback quando o pedido foi todo pago com saldo', () => {
    expect(cashbackEarnedFor(20_000, 0, 20_000, 5)).toBe(0);
  });

  it('pontos usam a mesma base e truncam para baixo', () => {
    expect(pointsEarnedFor(20_050, 0, 0, 1)).toBe(200);
  });

  it('multiplicador de ocasião dobra os pontos', () => {
    expect(pointsEarnedFor(10_000, 0, 0, 1, 2)).toBe(200);
  });

  it('resgate abaixo do mínimo não vale nada', () => {
    expect(pointsRedemptionValue(300, 1, 500)).toBe(0);
    expect(pointsRedemptionValue(500, 1, 500)).toBe(500);
  });
});

describe('prorateDeduction', () => {
  const items = [
    { categoryId: 'buques', amount: 15_000 },
    { categoryId: 'presentes', amount: 5000 },
  ];

  it('rateia proporcionalmente ao valor de cada item', () => {
    const net = prorateDeduction(items, 4000);
    expect(net).toEqual([
      { categoryId: 'buques', amount: 12_000 },
      { categoryId: 'presentes', amount: 4000 },
    ]);
  });

  it('a soma dos líquidos bate exatamente com o total, sem centavo perdido', () => {
    const odd = [
      { categoryId: 'a', amount: 3333 },
      { categoryId: 'b', amount: 3333 },
      { categoryId: 'c', amount: 3334 },
    ];
    const net = prorateDeduction(odd, 1000);
    const sum = net.reduce((total, item) => total + item.amount, 0);
    expect(sum).toBe(10_000 - 1000);
  });

  it('dedução maior que o pedido zera tudo, nunca fica negativo', () => {
    const net = prorateDeduction(items, 999_999);
    expect(net.every((item) => item.amount === 0)).toBe(true);
  });

  it('sem dedução, devolve os itens intactos', () => {
    expect(prorateDeduction(items, 0)).toEqual(items);
  });

  it('pedido vazio não quebra', () => {
    expect(prorateDeduction([], 500)).toEqual([]);
  });
});
