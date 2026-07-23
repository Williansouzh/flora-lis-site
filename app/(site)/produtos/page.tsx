import type { Metadata } from 'next'
import { Suspense } from 'react'
import { productRepository } from '@/lib/repositories'
import { ProductFilters } from '@/components/products/product-filters'
import { ProductGrid } from '@/components/products/product-grid'
import { ProductPagination } from '@/components/products/product-pagination'
import { SectionHeading } from '@/components/shared/section-heading'
import { CATEGORY_LABELS, PRODUCT_CATEGORIES } from '@/lib/constants'
import type { ProductCategory } from '@/types/product'

export const metadata: Metadata = {
  title: 'Produtos',
  description:
    'Explore buquês, arranjos e presentes florais artesanais da Flora & Lis.',
}

const PAGE_SIZE = 12

function isCategory(value?: string): value is ProductCategory {
  return !!value && (PRODUCT_CATEGORIES as readonly string[]).includes(value)
}

/** "150" (reais, da URL) → 15000 (centavos). Vazio/inválido → undefined. */
function toCents(reais?: string): number | undefined {
  if (!reais) return undefined
  const n = Number(reais)
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : undefined
}

export default async function ProdutosPage({
  searchParams,
}: {
  searchParams: Promise<{ categoria?: string; busca?: string; pagina?: string; min?: string; max?: string }>
}) {
  const { categoria, busca, pagina, min, max } = await searchParams
  const page = Math.max(1, Number(pagina) || 1)

  const { products, total, pages } = await productRepository.findAllPaginated({
    onlyActive: true,
    category: isCategory(categoria) ? categoria : undefined,
    search: busca,
    minPrice: toCents(min),
    maxPrice: toCents(max),
    page,
    limit: PAGE_SIZE,
  }).catch(() => ({ products: [], total: 0, pages: 0 }))

  const rawSearchParams: Record<string, string> = {}
  if (categoria) rawSearchParams.categoria = categoria
  if (busca) rawSearchParams.busca = busca
  if (min) rawSearchParams.min = min
  if (max) rawSearchParams.max = max

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 md:px-6 md:py-16">
      <SectionHeading
        align="left"
        eyebrow="Nossa loja"
        title={isCategory(categoria) ? CATEGORY_LABELS[categoria] : 'Todos os produtos'}
        description="Cada peça é montada à mão no dia da entrega, com flores fresquíssimas selecionadas pela nossa equipe."
      />

      <div className="mt-8">
        <Suspense fallback={null}>
          <ProductFilters />
        </Suspense>
      </div>

      <p className="mt-6 text-sm text-muted-foreground" aria-live="polite">
        {total}{' '}
        {total === 1 ? 'produto encontrado' : 'produtos encontrados'}
        {pages > 1 && (
          <span className="ml-1">
            — página {page} de {pages}
          </span>
        )}
      </p>

      <div className="mt-6">
        {products.length > 0 ? (
          <ProductGrid products={products} />
        ) : (
          <div className="rounded-xl border border-dashed border-border py-16 text-center">
            <p className="font-serif text-lg text-foreground">
              Nenhum produto encontrado
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              Tente ajustar a busca ou escolher outra categoria.
            </p>
          </div>
        )}
      </div>

      <ProductPagination page={page} pages={pages} searchParams={rawSearchParams} />
    </div>
  )
}
