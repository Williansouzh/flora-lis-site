export const PRODUCT_CATEGORIES = [
  'romance',
  'buques',
  'eventos',
  'presentes',
  'cartoes',
] as const

export type ProductCategory = (typeof PRODUCT_CATEGORIES)[number]

/*
 * Os RÓTULOS das categorias vivem no catálogo (`products.categories.*`). Os
 * valores continuam sendo os identificadores persistidos — chave opaca, não
 * texto. Vocabulário compartilhado entre vitrine, painel e PDV.
 */

/**
 * Variação de produto (tamanho/cor). `price` é o preço FINAL da variação em
 * centavos. O estoque é compartilhado no nível do produto.
 */
export interface ProductVariant {
  /** Opcional durante a janela de compatibilidade com documentos pré-migration. */
  id?: string
  sku?: string
  label: string
  price: number
  isActive?: boolean
  inventoryPolicy?: 'shared_product'
  productionPolicy?: 'finished_good' | 'composition'
}

/**
 * Vídeo curto do produto (ADR-0005). Sempre vem com um pôster: a vitrine mostra
 * o pôster e só baixa o vídeo quando ele aparece na tela.
 */
export interface ProductVideo {
  url: string
  posterUrl: string
  /** Duração em segundos (até 30). */
  durationSec: number
}

/**
 * Forma (shape) idêntica ao documento futuro do MongoDB.
 * `id` substituirá `_id` (string) na migração.
 * `price`/`discountPrice` em centavos para evitar erros de ponto flutuante.
 */
export interface Product {
  id: string
  sku?: string
  barcode?: string
  slug: string
  name: string
  shortDescription: string
  description: string
  category: ProductCategory
  categoryIds?: string[]
  price: number
  discountPrice?: number | null
  /** Custo unitário corrente em centavos (base para margem/lucro). */
  cost?: number | null
  images: string[]
  /** Vídeos curtos (opcional). As fotos continuam em `images`. */
  videos?: ProductVideo[]
  /**
   * Saldo do campo legado. Durante o cutover (incremento 028) ele continua
   * preenchido — como espelho quando a loja já está na projeção. Para decidir
   * "esgotado", use `availability`.
   */
  stock: number
  /**
   * Disponibilidade resolvida pela API: `available` é o número que decide a
   * venda, e `source` diz se ele veio da projeção de saldo ou do campo legado.
   */
  availability?: {
    onHand: number
    reserved: number
    available: number
    source: 'product' | 'balance'
  }
  /** Limite para alerta de estoque baixo (estoque <= limite). */
  lowStockThreshold?: number
  isActive: boolean
  isFeatured: boolean
  /** Variações (tamanho/cor). Vazio ou ausente = produto sem variação. */
  variants?: ProductVariant[]
  ncm?: string
  cest?: string
  origem?: string
  cfop?: string
  csosn?: string
  cst?: string
  unidade?: string
  /** Peso e medidas da embalagem, para cotar o frete nacional. Vazio = vale a embalagem padrão da loja. */
  weightGrams?: number | null
  heightCm?: number | null
  widthCm?: number | null
  lengthCm?: number | null
  createdAt: string
  updatedAt: string
}

/** Campos aceitos ao criar/atualizar um produto (sem metadados gerados). */
export type ProductInput = Omit<
  Product,
  'id' | 'createdAt' | 'updatedAt' | 'slug'
> & {
  slug?: string
}
