import 'server-only'
import type { Product } from '@/types/product'
import { deepAccentFrom, deriveFlowerTheme, type FlowerTheme } from '@/lib/flower-theme'
import { probeImage } from '@/lib/image-probe'
import { formatCurrency } from '@/lib/utils/format'

/**
 * Um slide do hero de buquês: tudo já resolvido no servidor (texto, preço
 * formatado, paleta), para o palco no navegador só animar. Serializável.
 */
export interface FlowerSlideData {
  id: string
  href: string
  name: string
  description: string
  priceLabel: string
  /** Preço antigo, só quando há desconto de verdade. */
  compareLabel?: string
  image: { src: string; alt: string }
  /** Foto com fundo transparente: flutua sobre o gradiente. Senão ganha moldura. */
  cutout: boolean
  theme: FlowerTheme
}

export const MAX_FLOWER_SLIDES = 6
const DESCRIPTION_MAX = 140

/** Primeira frase que cabe, sem cortar palavra no meio. */
export function shortCopy(text: string, max = DESCRIPTION_MAX): string {
  const clean = text.replace(/\s+/g, ' ').trim()
  if (clean.length <= max) return clean
  const cut = clean.slice(0, max)
  const lastSpace = cut.lastIndexOf(' ')
  return `${cut.slice(0, lastSpace > max * 0.6 ? lastSpace : max).replace(/[,;:.\s]+$/, '')}…`
}

/**
 * Transforma produtos em slides. Produto sem foto é ignorado (não há o que
 * mostrar em tela cheia). `baseAccent` é a cor da loja/campanha: vale para a
 * foto sem cor definida (cinza, branca) e para quando a sonda falha.
 */
export async function buildFlowerSlides(
  products: readonly Product[],
  baseAccent: string | undefined,
  limit = MAX_FLOWER_SLIDES,
): Promise<FlowerSlideData[]> {
  const usable = products.filter((p) => p.images?.[0]).slice(0, limit)
  const probes = await Promise.all(usable.map((p) => probeImage(p.images[0])))

  return usable.map((product, i) => {
    const { cutout, color } = probes[i]
    const onSale =
      product.discountPrice != null && product.discountPrice > 0 && product.discountPrice < product.price
    const price = onSale ? (product.discountPrice as number) : product.price
    const copy = product.shortDescription?.trim() || product.description || ''
    return {
      id: product.id,
      href: `/produtos/${product.slug}`,
      name: product.name,
      description: shortCopy(copy),
      priceLabel: formatCurrency(price),
      ...(onSale ? { compareLabel: formatCurrency(product.price) } : {}),
      image: { src: product.images[0], alt: product.name },
      cutout,
      theme: deriveFlowerTheme(deepAccentFrom(color, baseAccent)),
    }
  })
}
