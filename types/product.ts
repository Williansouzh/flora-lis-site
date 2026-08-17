export const PRODUCT_CATEGORIES = [
  'romance',
  'buques',
  'eventos',
  'presentes',
  'cartoes',
] as const

export type ProductCategory = (typeof PRODUCT_CATEGORIES)[number]

export const CATEGORY_LABELS: Record<ProductCategory, string> = {
  romance: 'Romance',
  buques: 'Buquês',
  eventos: 'Eventos',
  presentes: 'Presentes',
  cartoes: 'Cartões',
}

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
  stock: number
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
