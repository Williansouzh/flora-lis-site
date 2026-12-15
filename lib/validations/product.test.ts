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

describe('productSchema — vídeos curtos', () => {
  const video = {
    url: '/uploads/6b1b5449c14141b41a69af98/0b9f2c1e-7a4d-4f3e-9c1a-2d5b8e6f7a10.mp4',
    posterUrl: '/uploads/6b1b5449c14141b41a69af98/5d1c3a9e-2b7f-4c60-8e1d-9a4f6b2c3d11.webp',
    durationSec: 18.4,
  }

  it('vídeos são opcionais e o round-trip os preserva', () => {
    expect(productSchema.parse(validProduct).videos).toBeUndefined()
    expect(productSchema.parse({ ...validProduct, videos: [video] }).videos).toEqual([video])
  })

  it('recusa mais de 3 vídeos e duração acima de 30 s', () => {
    expect(productSchema.safeParse({ ...validProduct, videos: [video, video, video, video] }).success).toBe(false)
    const long = productSchema.safeParse({ ...validProduct, videos: [{ ...video, durationSec: 31 }] })
    expect(long.success).toBe(false)
    expect(JSON.stringify(long.error?.issues)).toContain('no máximo 30 segundos')
  })

  it('recusa vídeo sem pôster', () => {
    const { posterUrl: _posterUrl, ...withoutPoster } = video
    void _posterUrl
    expect(productSchema.safeParse({ ...validProduct, videos: [withoutPoster] }).success).toBe(false)
  })
})

describe('productSchema — categorias adicionais', () => {
  it('aceita id do Nest (ObjectId) e da API .NET (UUID)', () => {
    const categoryIds = ['6b1b5449c14141b41a69af98', '3f2b8c1e-7a4d-4f3e-9c1a-2d5b8e6f7a10']
    expect(productSchema.parse({ ...validProduct, categoryIds }).categoryIds).toEqual(categoryIds)
  })

  it('recusa id em outro formato', () => {
    expect(productSchema.safeParse({ ...validProduct, categoryIds: ['flores'] }).success).toBe(false)
  })
})

describe('productSchema — peso e medidas', () => {
  it('aceita a embalagem completa, parcial ou vazia (null limpa)', () => {
    expect(productSchema.safeParse({ ...validProduct, weightGrams: 800, heightCm: 15, widthCm: 25, lengthCm: 30 }).success).toBe(true)
    expect(productSchema.safeParse({ ...validProduct, weightGrams: 800 }).success).toBe(true)
    expect(productSchema.safeParse({ ...validProduct, weightGrams: null, heightCm: null, widthCm: null, lengthCm: null }).success).toBe(true)
    expect(productSchema.safeParse(validProduct).success).toBe(true)
  })

  it('recusa zero, negativo e fracionado', () => {
    for (const value of [0, -5, 1.5]) {
      expect(productSchema.safeParse({ ...validProduct, weightGrams: value }).success).toBe(false)
      expect(productSchema.safeParse({ ...validProduct, lengthCm: value }).success).toBe(false)
    }
  })
})

