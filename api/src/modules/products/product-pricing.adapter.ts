import type { PriceLineInput } from '../pricing/pricing.contracts';
import type { ProductDocument } from './schemas/product.schema';

export interface ProductPricingSelection {
  lineId: string;
  quantity: number;
  variantId?: string | null;
  /** Compatibilidade temporária com carrinhos que ainda enviam o label. */
  variantLabel?: string | null;
}

/**
 * Traduz o catálogo atual para o contrato de pricing sem colocar regra de
 * seleção de Product dentro do núcleo puro. Retorna null para seleção inválida.
 */
export function productPriceLine(
  product: ProductDocument,
  selection: ProductPricingSelection,
): PriceLineInput | null {
  if (!product.isActive) return null;

  const variants = product.variants ?? [];
  const variant = selection.variantId
    ? variants.find((candidate) => candidate.id === selection.variantId)
    : selection.variantLabel
      ? variants.find((candidate) => candidate.label === selection.variantLabel)
      : null;

  if ((selection.variantId || selection.variantLabel) && !variant) return null;
  if (variants.length > 0 && !variant) return null;
  if (variant && !variant.isActive) return null;

  return {
    lineId: selection.lineId,
    productId: product.id as string,
    variantId: variant?.id ?? null,
    quantity: selection.quantity,
    listUnitPrice: variant?.price ?? product.price,
    // O comportamento legado é preservado: discountPrice só vale no produto
    // sem variant; variants já carregam o preço final próprio.
    unitPrice: variant?.price ?? product.discountPrice ?? product.price,
  };
}
