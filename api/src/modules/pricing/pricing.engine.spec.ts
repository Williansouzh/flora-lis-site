import type { PromotionPolicy } from './pricing.contracts';
import { PricingInputError, quotePrice } from './pricing.engine';

function promotion(
  overrides: Partial<PromotionPolicy> = {},
): PromotionPolicy {
  return {
    id: 'coupon-10',
    source: 'coupon',
    sourceId: 'coupon-10',
    label: 'Cupom 10%',
    priority: 100,
    combinability: 'stackable',
    conditions: [],
    action: { type: 'percentage_discount', basisPoints: 1_000 },
    ...overrides,
  };
}

describe('pricing engine', () => {
  it('calcula em centavos e explica desconto do catálogo e promoção', () => {
    const quote = quotePrice({
      lines: [{
        lineId: 'line-1', productId: 'product-1', variantId: null,
        quantity: 3, listUnitPrice: 1_001, unitPrice: 999,
      }],
      promotions: [promotion()],
    });

    expect(quote).toMatchObject({
      pricingVersion: 'price-quote/v1',
      currency: 'BRL',
      merchandiseSubtotal: 3_003,
      merchandiseDiscount: 306,
      merchandiseTotal: 2_697,
      total: 2_697,
    });
    expect(quote.adjustments).toEqual([
      expect.objectContaining({ kind: 'catalog_discount', amount: 6 }),
      expect.objectContaining({ kind: 'percentage_discount', amount: 300 }),
    ]);
  });

  it('aplica stackables por prioridade e limita desconto ao saldo restante', () => {
    const quote = quotePrice({
      lines: [{
        lineId: 'line-1', productId: 'product-1', variantId: null,
        quantity: 1, listUnitPrice: 1_000, unitPrice: 1_000,
      }],
      promotions: [
        promotion({
          id: 'fixed', priority: 10,
          action: { type: 'fixed_discount', amount: 600 },
        }),
        promotion({ id: 'percent', priority: 20, sourceId: 'percent' }),
      ],
    });

    expect(quote.adjustments.map(({ sourceId, amount }) => ({ sourceId, amount })))
      .toEqual([
        { sourceId: 'percent', amount: 100 },
        { sourceId: 'coupon-10', amount: 600 },
      ]);
    expect(quote.total).toBe(300);
  });

  it('uma política exclusiva elimina as demais e respeita prioridade', () => {
    const quote = quotePrice({
      lines: [{
        lineId: 'line-1', productId: 'product-1', variantId: null,
        quantity: 1, listUnitPrice: 1_000, unitPrice: 1_000,
      }],
      promotions: [
        promotion({ id: 'stackable', priority: 999 }),
        promotion({
          id: 'exclusive-low', sourceId: 'exclusive-low', priority: 10,
          combinability: 'exclusive',
          action: { type: 'fixed_discount', amount: 800 },
        }),
        promotion({
          id: 'exclusive-high', sourceId: 'exclusive-high', priority: 20,
          combinability: 'exclusive',
          action: { type: 'fixed_discount', amount: 100 },
        }),
      ],
    });

    expect(quote.adjustments).toEqual([
      expect.objectContaining({ sourceId: 'exclusive-high', amount: 100 }),
    ]);
    expect(quote.total).toBe(900);
  });

  it('avalia mínimo antes de promoções e representa frete grátis', () => {
    const belowMinimum = quotePrice({
      lines: [{
        lineId: 'line-1', productId: 'product-1', variantId: null,
        quantity: 1, listUnitPrice: 999, unitPrice: 999,
      }],
      shippingAmount: 500,
      promotions: [promotion({
        conditions: [{ type: 'minimum_merchandise_total', amount: 1_000 }],
        action: { type: 'free_shipping' },
      })],
    });
    expect(belowMinimum.adjustments).toEqual([]);
    expect(belowMinimum.total).toBe(1_499);

    const eligible = quotePrice({
      lines: [{
        lineId: 'line-1', productId: 'product-1', variantId: null,
        quantity: 1, listUnitPrice: 1_000, unitPrice: 1_000,
      }],
      shippingAmount: 500,
      promotions: [promotion({
        conditions: [{ type: 'minimum_merchandise_total', amount: 1_000 }],
        action: { type: 'free_shipping' },
      })],
    });
    expect(eligible.adjustments).toEqual([
      expect.objectContaining({ kind: 'free_shipping', amount: 500 }),
    ]);
    expect(eligible.total).toBe(1_000);
  });

  it('é determinístico no replay da mesma entrada', () => {
    const input = {
      lines: [{
        lineId: 'line-1', productId: 'product-1', variantId: null,
        quantity: 2, listUnitPrice: 4_500, unitPrice: 4_000,
      }],
      shippingAmount: 1_200,
      promotions: [promotion()],
    };
    expect(quotePrice(input)).toEqual(quotePrice(input));
  });

  it('mantém total não negativo para uma matriz de valores', () => {
    for (let price = 0; price <= 2_000; price += 137) {
      for (let discount = 0; discount <= 3_000; discount += 211) {
        const quote = quotePrice({
          lines: [{
            lineId: 'line-1', productId: 'product-1', variantId: null,
            quantity: 3, listUnitPrice: price, unitPrice: price,
          }],
          promotions: [promotion({
            action: { type: 'fixed_discount', amount: discount },
          })],
        });
        expect(quote.total).toBeGreaterThanOrEqual(0);
        expect(quote.merchandiseSubtotal - quote.merchandiseDiscount)
          .toBe(quote.merchandiseTotal);
      }
    }
  });

  it('rejeita floats, negativos, IDs repetidos e preço efetivo acima da lista', () => {
    const base = {
      lineId: 'line-1', productId: 'product-1', variantId: null,
      quantity: 1, listUnitPrice: 1_000, unitPrice: 1_000,
    };
    expect(() => quotePrice({ lines: [{ ...base, unitPrice: 1_000.5 }] }))
      .toThrow(PricingInputError);
    expect(() => quotePrice({ lines: [{ ...base, quantity: 0 }] }))
      .toThrow(PricingInputError);
    expect(() => quotePrice({ lines: [{ ...base, unitPrice: 1_001 }] }))
      .toThrow(PricingInputError);
    expect(() => quotePrice({ lines: [base, base] }))
      .toThrow('lineId deve ser único');
    expect(() => quotePrice({
      lines: [base, { ...base, lineId: ' line-1 ' }],
    })).toThrow('lineId deve ser único');
  });

  it('valida também políticas inelegíveis e calcula percentual sem overflow intermediário', () => {
    const line = {
      lineId: 'line-1', productId: 'product-1', variantId: null,
      quantity: 1, listUnitPrice: Number.MAX_SAFE_INTEGER,
      unitPrice: Number.MAX_SAFE_INTEGER,
    };
    expect(quotePrice({
      lines: [line],
      promotions: [promotion({
        action: { type: 'percentage_discount', basisPoints: 10_000 },
      })],
    }).total).toBe(0);

    expect(() => quotePrice({
      lines: [{ ...line, listUnitPrice: 1_000, unitPrice: 1_000 }],
      promotions: [promotion({
        conditions: [{ type: 'minimum_merchandise_total', amount: 2_000 }],
        action: { type: 'percentage_discount', basisPoints: 10_001 },
      })],
    })).toThrow('basisPoints deve estar entre 0 e 10000');
  });
});
