import type { Metadata } from 'next'
import { Suspense } from 'react'
import { productRepository } from '@/lib/repositories'
import { ProductFilters } from '@/components/products/product-filters'
import { ProductGrid } from '@/components/products/product-grid'
import { SectionHeading } from '@/components/shared/section-heading'
import { CATEGORY_LABELS, PRODUCT_CATEGORIES } from '@/lib/constants'
import type { ProductCategory } from '@/types/product'

export const metadata: Metadata = {
  title: 'Produtos',
  description:
    'Explore buquês, arranjos e presentes florais artesanais da Flora & Lis.',
}

function isCategory(value?: string): value is ProductCategory {
  return !!value && (PRODUCT_CATEGORIES as readonly string[]).includes(value)
}

export default async function ProdutosPage({
  searchParams,
}: {
  searchParams: Promise<{ categoria?: string; busca?: string }>
}) {
  const { categoria, busca } = await searchParams
  const products = await productRepository.findAll({
    onlyActive: true,
    category: isCategory(categoria) ? categoria : undefined,
    search: busca,
  })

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
        {products.length}{' '}
        {products.length === 1 ? 'produto encontrado' : 'produtos encontrados'}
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
    </div>
  )
}
