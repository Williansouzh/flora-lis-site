import { describe, expect, it } from 'vitest'
import type { Product } from '@/types/product'
import { isLowStock, marginBand, marginPct, productsKey } from './product-model'

const product = (patch: Partial<Product> = {}): Product => ({
  id: 'p1', slug: 'rosas', name: 'Rosas', shortDescription: '', description: '', category: 'buques',
  price: 10000, cost: 5000, images: [], stock: 10, isActive: true, isFeatured: false,
  createdAt: '', updatedAt: '', ...patch,
})

describe('product model', () => {
  it('builds stable pagination keys and trims optional search', () => {
    expect(productsKey(2, '')).toBe('/api/products?page=2&limit=20')
    expect(productsKey(3, '  rosas especiais  ')).toBe('/api/products?page=3&limit=20&search=rosas+especiais')
  })

  it('uses the product threshold or the default low-stock threshold', () => {
    expect(isLowStock(product({ stock: 3 }))).toBe(true)
    expect(isLowStock(product({ stock: 4 }))).toBe(false)
    expect(isLowStock(product({ stock: 5, lowStockThreshold: 5 }))).toBe(true)
  })

  it('calculates margin over the effective discounted price', () => {
    expect(marginPct(product())).toBe(50)
    expect(marginPct(product({ price: 10000, discountPrice: 8000, cost: 6000 }))).toBe(25)
  })

  it('does not invent margins without cost or a positive price', () => {
    expect(marginPct(product({ cost: null }))).toBeNull()
    expect(marginPct(product({ price: 0 }))).toBeNull()
  })

  it.each([
    [-10, 'Prejuízo', 'text-destructive'], [20, 'Margem baixa', 'text-vinho'],
    [40, 'Margem média', 'color-mix'], [50, 'Margem saudável', 'text-musgo'],
  ])('classifies margin %s with redundant text and color', (margin, hint, className) => {
    const band = marginBand(margin as number)
    expect(band.hint).toContain(hint)
    expect(band.className).toContain(className)
  })
})
