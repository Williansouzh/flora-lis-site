export interface CartItem {
  productId: string
  slug: string
  name: string
  image: string
  /** Variação escolhida (ex.: "M"). null = produto sem variação. */
  variantLabel: string | null
  unitPrice: number // preço efetivo (com desconto, se houver) em centavos
  quantity: number
  stock: number
}

/** Identidade de uma linha do carrinho: produto + variação. */
export function isSameCartLine(
  item: Pick<CartItem, 'productId' | 'variantLabel'>,
  productId: string,
  variantLabel: string | null,
): boolean {
  return item.productId === productId && (item.variantLabel ?? null) === variantLabel
}
