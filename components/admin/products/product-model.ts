import type { Product } from '@/types/product'
import { availableOf } from '@/lib/product-availability'

export const PRODUCTS_PAGE_SIZE = 20
const DEFAULT_LOW_STOCK = 3
const MARGIN_LOW = 30
const MARGIN_HEALTHY = 50

export function productsKey(page: number, search: string) {
  const params = new URLSearchParams({ page: String(page), limit: String(PRODUCTS_PAGE_SIZE) })
  if (search.trim()) params.set('search', search.trim())
  return `/api/products?${params.toString()}`
}

export function isLowStock(product: Product) {
  return availableOf(product) <= (product.lowStockThreshold ?? DEFAULT_LOW_STOCK)
}

export function marginPct(product: Product): number | null {
  if (product.cost == null) return null
  const price = product.discountPrice ?? product.price
  if (price <= 0) return null
  return Math.round(((price - product.cost) / price) * 100)
}

export function marginBand(margin: number): { className: string; hint: string } {
  if (margin < 0) return { className: 'text-destructive font-medium', hint: 'Prejuízo: o preço está abaixo do custo.' }
  if (margin < MARGIN_LOW) return { className: 'text-vinho', hint: `Margem baixa (abaixo de ${MARGIN_LOW}%).` }
  if (margin < MARGIN_HEALTHY) return {
    className: 'text-[color-mix(in_srgb,var(--dourado)_60%,black)]',
    hint: `Margem média (${MARGIN_LOW}–${MARGIN_HEALTHY}%).`,
  }
  return { className: 'text-musgo font-medium', hint: `Margem saudável (${MARGIN_HEALTHY}% ou mais).` }
}
