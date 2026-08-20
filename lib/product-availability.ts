import type { Product } from '@/types/product'

type WithAvailability = Pick<Product, 'stock'> &
  Partial<Pick<Product, 'availability'>>

/**
 * Quantas unidades a loja pode vender agora.
 *
 * Prefere a disponibilidade resolvida pela API (projeção de saldo menos
 * reservas) e cai no campo legado quando ela não veio — resposta de versão
 * antiga, produto ainda sem projeção ou payload reduzido. Sem esse fallback,
 * um deploy fora de ordem faria a vitrine mostrar tudo esgotado.
 */
export function availableOf(product: WithAvailability): number {
  const available = product.availability?.available
  return typeof available === 'number' ? available : (product.stock ?? 0)
}

/** O produto pode ser comprado agora? */
export function isSoldOut(product: WithAvailability): boolean {
  return availableOf(product) <= 0
}
