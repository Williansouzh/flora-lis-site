import type { Metadata } from 'next'
import { Suspense } from 'react'
import { productRepository, settingsRepository } from '@/lib/repositories'
import { getTenantHost } from '@/lib/api/public-cache'
import { ProductFilters } from '@/components/products/product-filters'
import { ProductGrid } from '@/components/products/product-grid'
import { ProductGridSkeleton } from '@/components/products/product-grid-skeleton'
import { Loader } from '@/components/ui/loader'
import { ProductPagination } from '@/components/products/product-pagination'
import { SectionHeading } from '@/components/shared/section-heading'
import { PRODUCT_CATEGORIES } from '@/lib/constants'
import type { ProductCategory } from '@/types/product'
import type { StoreTheme } from '@/types/settings'
import { loaderText, loadingValue } from '@/types/loading'
import { getTranslations } from 'next-intl/server'
import { serverLabels } from '@/lib/i18n/server-labels'

/** Textos dos filtros — o componente é client e não pode resolvê-los. */
const FILTER_KEYS = [
  'searchPlaceholder',
  'search',
  'categories',
  'min',
  'max',
] as const

export const metadata: Metadata = {
  title: 'Produtos',
  description:
    'Explore buquês, arranjos e presentes florais artesanais da Flora & Lis.',
}

const PAGE_SIZE = 12

function isCategory(value?: string): value is ProductCategory {
  return !!value && (PRODUCT_CATEGORIES as readonly string[]).includes(value)
}

function catalogSlug(value?: string): string | undefined {
  return value && /^[a-z0-9-]{1,60}$/.test(value) ? value : undefined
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
  searchParams: Promise<{
    categoria?: string
    colecao?: string
    busca?: string
    pagina?: string
    min?: string
    max?: string
  }>
}) {
  const [ts, categoryLabels, filterLabels, tg] = await Promise.all([
    getTranslations('storefront.products'),
    serverLabels('products.categories', PRODUCT_CATEGORIES),
    serverLabels('products.filters', FILTER_KEYS),
    getTranslations('products.grid'),
  ])
  const params = await searchParams
  const { categoria, colecao, busca, pagina, min, max } = params
  const page = Math.max(1, Number(pagina) || 1)

  /*
   * O tema é lido aqui só para escolher a APARÊNCIA da espera. Não custa
   * requisição extra: o layout já leu as mesmas settings e o `getCached`
   * atende as duas do mesmo registro por tenant.
   */
  const theme = await settingsRepository
    .getCached(await getTenantHost())
    .then((settings) => settings.theme)
    .catch(() => undefined)

  const rawSearchParams: Record<string, string> = {}
  if (categoria) rawSearchParams.categoria = categoria
  if (colecao) rawSearchParams.colecao = colecao
  if (busca) rawSearchParams.busca = busca
  if (min) rawSearchParams.min = min
  if (max) rawSearchParams.max = max

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 md:px-6 md:py-16">
      <SectionHeading
        align="left"
        eyebrow={ts('eyebrow')}
        title={
          isCategory(categoria) ? categoryLabels[categoria] : ts('allTitle')
        }
        description={ts('description')}
      />

      <div className="mt-8">
        <Suspense fallback={null}>
          <ProductFilters
            categoryLabels={categoryLabels}
            labels={filterLabels}
          />
        </Suspense>
      </div>

      {/*
        A busca dos produtos foi empurrada para dentro de `<ProductResults>`
        para que exista uma fronteira de Suspense AQUI: assim o título e os
        filtros aparecem na hora e só a grade espera. O `key` faz a fronteira
        reabrir a cada mudança de filtro — sem ele, o React reaproveita a
        subárvore e o esqueleto nunca voltaria numa troca de categoria.
      */}
      <Suspense
        key={JSON.stringify(params)}
        fallback={
          <ProductsPending theme={theme} loadingLabel={tg('loading')} />
        }
      >
        <ProductResults
          categoria={categoria}
          colecao={colecao}
          busca={busca}
          min={min}
          max={max}
          page={page}
          rawSearchParams={rawSearchParams}
        />
      </Suspense>
    </div>
  )
}

/** Espera da vitrine: esqueleto da grade, ou o loader se a loja preferir. */
function ProductsPending({
  theme,
  loadingLabel,
}: {
  theme?: StoreTheme
  loadingLabel: string
}) {
  if (loadingValue(theme, 'skeletonEnabled') === 'on') {
    return (
      <div className="mt-12">
        <ProductGridSkeleton count={PAGE_SIZE / 2} />
      </div>
    )
  }
  return (
    <div className="mt-16 flex justify-center">
      <Loader
        style={loadingValue(theme, 'loaderStyle')}
        label={loaderText(theme)}
        ariaLabel={loadingLabel}
      />
    </div>
  )
}

async function ProductResults({
  categoria,
  colecao,
  busca,
  min,
  max,
  page,
  rawSearchParams,
}: {
  categoria?: string
  colecao?: string
  busca?: string
  min?: string
  max?: string
  page: number
  rawSearchParams: Record<string, string>
}) {
  const { products, total, pages } = await productRepository
    .findAllPaginated({
      onlyActive: true,
      category: catalogSlug(categoria),
      collection: catalogSlug(colecao),
      search: busca,
      minPrice: toCents(min),
      maxPrice: toCents(max),
      page,
      limit: PAGE_SIZE,
    })
    .catch(() => ({ products: [], total: 0, pages: 0 }))

  return (
    <>
      <p className="mt-6 text-sm text-muted-foreground" aria-live="polite">
        {total} {total === 1 ? 'produto encontrado' : 'produtos encontrados'}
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

      <ProductPagination
        page={page}
        pages={pages}
        searchParams={rawSearchParams}
      />
    </>
  )
}
