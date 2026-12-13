import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Product } from '@/types/product'

vi.mock('server-only', () => ({}))
const probeImage = vi.fn()
vi.mock('@/lib/image-probe', () => ({ probeImage: (src: string) => probeImage(src) }))

import { deriveFlowerTheme } from '@/lib/flower-theme'
import { buildFlowerSlides, shortCopy } from './flower-slides'

function product(over: Partial<Product> = {}): Product {
  return {
    id: 'p1',
    slug: 'buque-rosas',
    name: 'Buquê de rosas',
    shortDescription: 'Doze rosas de cetim feitas à mão.',
    description: 'Descrição longa.',
    price: 18900,
    images: ['/uploads/loja/a.webp'],
    ...over,
  } as Product
}

describe('shortCopy', () => {
  it('mantém o texto curto como está e normaliza espaços', () => {
    expect(shortCopy('  Rosas   de\ncetim  ')).toBe('Rosas de cetim')
  })
  it('corta no limite sem partir palavra e sem pontuação solta no fim', () => {
    const out = shortCopy('Rosas de cetim montadas à mão, uma a uma, com o tema que a pessoa ama: cores, personagens, música e até luzes para o presente.', 60)
    expect(out.endsWith('…')).toBe(true)
    expect(out).not.toMatch(/[,;:.]…$/)
    expect(out.length).toBeLessThanOrEqual(61)
    // Não corta no meio de uma palavra: o que sobra é um prefixo do texto terminando em palavra inteira.
    const text = 'Rosas de cetim montadas à mão, uma a uma, com o tema que a pessoa ama: cores, personagens, música e até luzes para o presente.'
    const kept = out.slice(0, -1)
    expect(text.startsWith(kept)).toBe(true)
    expect(text[kept.length]).toMatch(/[\s,;:.]/)
  })
})

describe('buildFlowerSlides', () => {
  beforeEach(() => probeImage.mockReset())

  it('monta o slide com nome, descrição, preço formatado e link do produto', async () => {
    probeImage.mockResolvedValue({ cutout: true, color: '#c1274e' })
    const [slide] = await buildFlowerSlides([product()], '#b84a63')
    expect(slide).toMatchObject({
      id: 'p1',
      href: '/produtos/buque-rosas',
      name: 'Buquê de rosas',
      description: 'Doze rosas de cetim feitas à mão.',
      cutout: true,
      image: { src: '/uploads/loja/a.webp', alt: 'Buquê de rosas' },
    })
    expect(slide.priceLabel).toMatch(/189,00/)
    expect(slide.compareLabel).toBeUndefined()
  })

  it('mostra o preço antigo só quando o desconto é real', async () => {
    probeImage.mockResolvedValue({ cutout: false, color: null })
    const [promo, fake, zero] = await buildFlowerSlides(
      [
        product({ id: 'a', discountPrice: 14900 }),
        product({ id: 'b', discountPrice: 18900 }), // igual: não é desconto
        product({ id: 'c', discountPrice: 0 }), // zero: dado ausente, não "de graça"
      ],
      undefined,
    )
    expect(promo.priceLabel).toMatch(/149,00/)
    expect(promo.compareLabel).toMatch(/189,00/)
    expect(fake.priceLabel).toMatch(/189,00/)
    expect(fake.compareLabel).toBeUndefined()
    expect(zero.priceLabel).toMatch(/189,00/)
  })

  it('ignora produto sem foto e respeita o limite', async () => {
    probeImage.mockResolvedValue({ cutout: false, color: null })
    const many = Array.from({ length: 9 }, (_, i) => product({ id: `p${i}`, images: i === 2 ? [] : ['/uploads/loja/x.webp'] }))
    const slides = await buildFlowerSlides(many, undefined)
    expect(slides.map((s) => s.id)).not.toContain('p2')
    expect(slides.length).toBe(6)
  })

  it('cada buquê veste o palco com a cor dele, sempre escuro; sem cor usa a da loja', async () => {
    probeImage
      .mockResolvedValueOnce({ cutout: true, color: '#ffc0cb' })
      .mockResolvedValueOnce({ cutout: true, color: '#2255ff' })
      .mockResolvedValueOnce({ cutout: true, color: null })
    const slides = await buildFlowerSlides(
      [product({ id: 'a' }), product({ id: 'b' }), product({ id: 'c' })],
      '#b84a63',
    )
    expect(slides.every((s) => s.theme.mode === 'deep')).toBe(true)
    expect(slides[0].theme.bg).not.toBe(slides[1].theme.bg)
    expect(slides[2].theme.bg).toBe(deriveFlowerTheme('#b84a63').bg)
  })

  it('usa a descrição longa quando não há descrição curta', async () => {
    probeImage.mockResolvedValue({ cutout: false, color: null })
    const [slide] = await buildFlowerSlides([product({ shortDescription: '  ', description: 'Só a longa.' })], undefined)
    expect(slide.description).toBe('Só a longa.')
  })

  it('lista vazia devolve vazio sem sondar nada', async () => {
    expect(await buildFlowerSlides([], undefined)).toEqual([])
    expect(probeImage).not.toHaveBeenCalled()
  })
})
