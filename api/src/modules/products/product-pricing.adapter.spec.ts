import { productPriceLine } from './product-pricing.adapter';
import type { ProductDocument } from './schemas/product.schema';

const PRODUCT = {
  id: 'product-1',
  isActive: true,
  price: 10_000,
  discountPrice: 8_000,
  variants: [
    {
      id: 'var_111111111111111111111111',
      label: 'M',
      price: 12_000,
      isActive: true,
    },
    {
      id: 'var_222222222222222222222222',
      label: 'G',
      price: 15_000,
      isActive: false,
    },
  ],
} as ProductDocument;

describe('productPriceLine', () => {
  it('preserva a seleção legada por label e devolve identidade da variant', () => {
    expect(productPriceLine(PRODUCT, {
      lineId: 'line-1', quantity: 2, variantLabel: 'M',
    })).toEqual({
      lineId: 'line-1',
      productId: 'product-1',
      variantId: 'var_111111111111111111111111',
      quantity: 2,
      listUnitPrice: 12_000,
      unitPrice: 12_000,
    });
  });

  it('usa preço promocional apenas no produto sem variants', () => {
    const product = { ...PRODUCT, variants: [] } as unknown as ProductDocument;
    expect(productPriceLine(product, { lineId: 'line-1', quantity: 1 }))
      .toMatchObject({ listUnitPrice: 10_000, unitPrice: 8_000 });
  });

  it('recusa produto, variant ou seleção indisponível', () => {
    expect(productPriceLine({ ...PRODUCT, isActive: false } as ProductDocument, {
      lineId: 'line-1', quantity: 1, variantId: 'var_111111111111111111111111',
    })).toBeNull();
    expect(productPriceLine(PRODUCT, {
      lineId: 'line-1', quantity: 1, variantId: 'var_222222222222222222222222',
    })).toBeNull();
    expect(productPriceLine(PRODUCT, {
      lineId: 'line-1', quantity: 1, variantId: 'var_missing',
    })).toBeNull();
    expect(productPriceLine(PRODUCT, {
      lineId: 'line-1', quantity: 1,
    })).toBeNull();
  });
});
