import { describe, expect, it } from 'vitest'
import { productSchema } from './product'

const validProduct = {
  name: 'Buquê de rosas',
  shortDescription: 'Buquê clássico com rosas frescas.',
  description: 'Buquê clássico montado com rosas frescas selecionadas.',
  category: 'romance' as const,
  price: 12000,
  images: ['/images/buque.jpg'],
  stock: 10,
  isActive: true,
  isFeatured: false,
}

describe('productSchema — identidade de variantes', () => {
  it('preserva a identidade estável no round-trip do contrato frontend', () => {
    const variant = {
      id: 'var_a1b2c3d4e5f60718293a4b5c',
      sku: 'BUQ-ROSA-M',
      label: 'M',
      price: 12000,
      isActive: true,
      inventoryPolicy: 'shared_product' as const,
    }

    const parsed = productSchema.parse({ ...validProduct, variants: [variant] })

    expect(parsed.variants).toEqual([variant])
  })

  it('recusa SKUs de variante repetidos sem diferenciar caixa ou espaços', () => {
    const parsed = productSchema.safeParse({
      ...validProduct,
      variants: [
        { label: 'M', price: 12000, sku: ' BUQ-ROSA ' },
        { label: 'G', price: 15000, sku: 'buq-rosa' },
      ],
    })

    expect(parsed.success).toBe(false)
    if (!parsed.success) {
      expect(parsed.error.issues).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            message: 'As variações não podem ter SKUs repetidos.',
            path: ['variants'],
          }),
        ]),
      )
    }
  })
})
