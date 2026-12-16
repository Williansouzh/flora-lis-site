import type { Metadata } from 'next'
import { LocaleLink } from '@/components/i18n/locale-link'
import { headers } from 'next/headers'
import { safeJsonForScript } from '@/lib/security/safe-json'
import { notFound } from 'next/navigation'
import { ChevronRight } from 'lucide-react'
import { productRepository } from '@/lib/repositories'
import { formatCurrency } from '@/lib/utils/format'
import { ProductGallery } from '@/components/products/product-gallery'
import { getBaseUrl } from '@/lib/utils/base-url'
import { Badge } from '@/components/ui/badge'
import { ProductPurchase } from '@/components/products/product-purchase'
import { purchaseLabelsFrom } from '@/lib/i18n/purchase-labels'
import { serverLabels } from '@/lib/i18n/server-labels'

/** Textos das avaliações — o componente é client. */
const REVIEW_KEYS = [
  'title',
  'yours',
  'rating',
  'name',
  'namePlaceholder',
  'comment',
  'commentPlaceholder',
  'photoAlt',
] as const
import { ProductGrid } from '@/components/products/product-grid'
import { SectionHeading } from '@/components/shared/section-heading'
import { ProductReviews } from '@/components/site/product-reviews'
import { FunnelTracker } from '@/components/site/funnel-tracker'
import { isSoldOut } from '@/lib/product-availability'
import { getTranslations } from 'next-intl/server'

interface Params {
  params: Promise<{ slug: string }>
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params
  const product = await productRepository.findBySlug(slug)
  if (!product) return { title: 'Produto não encontrado' }
  return {
    title: product.name,
    description: product.shortDescription,
  }
}

export default async function ProdutoPage({ params }: Params) {
  const tc = await getTranslations('products')
  const tp = await getTranslations('products.purchase')
  const reviewLabels = await serverLabels('storefront.reviews', REVIEW_KEYS)
  const tpg = await getTranslations('storefront.pages.product')
  const { slug } = await params
  const product = await productRepository.findBySlug(slug)
  if (!product || !product.isActive) notFound()

  const related = (
    await productRepository
      .findAll({ onlyActive: true, category: product.category })
      .catch(() => [])
  )
    .filter((p) => p.id !== product.id)
    .slice(0, 4)

  const hasDiscount =
    typeof product.discountPrice === 'number' &&
    product.discountPrice < product.price

  // URL da loja que atende a request (multi-tenant), não da plataforma.
  const baseUrl = await getBaseUrl()
  const nonce = (await headers()).get('x-nonce') ?? undefined
  const effectivePrice = (product.discountPrice ?? product.price) / 100

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    description: product.description,
    image: product.images.map((img) =>
      img.startsWith('http') ? img : `${baseUrl}${img}`,
    ),
    offers: {
      '@type': 'Offer',
      price: effectivePrice.toFixed(2),
      priceCurrency: 'BRL',
      availability: isSoldOut(product)
        ? 'https://schema.org/OutOfStock'
        : 'https://schema.org/InStock',
      url: `${baseUrl}/produtos/${product.slug}`,
    },
  }

  const breadcrumbLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: tpg('breadcrumbHome'), item: baseUrl },
      { '@type': 'ListItem', position: 2, name: tpg('breadcrumbProducts'), item: `${baseUrl}/produtos` },
      { '@type': 'ListItem', position: 3, name: product.name, item: `${baseUrl}/produtos/${product.slug}` },
    ],
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 md:px-6 md:py-12">
      <FunnelTracker event="view_product" key={product.id} />
      <script
        nonce={nonce}
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonForScript(jsonLd) }}
      />
      <script
        nonce={nonce}
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonForScript(breadcrumbLd) }}
      />
      <nav
        aria-label={tpg('breadcrumb')}
        className="mb-6 flex items-center gap-1 text-sm text-muted-foreground"
      >
        <LocaleLink href="/" className="hover:text-foreground">
          {tpg('breadcrumbHome')}
        </LocaleLink>
        <ChevronRight className="size-3.5" />
        <LocaleLink href="/produtos" className="hover:text-foreground">
          {tpg('breadcrumbProducts')}
        </LocaleLink>
        <ChevronRight className="size-3.5" />
        <span className="text-foreground">{product.name}</span>
      </nav>

      <div className="grid gap-8 md:grid-cols-2 md:gap-12">
        <ProductGallery
          images={product.images}
          videos={product.videos}
          name={product.name}
          soldOut={isSoldOut(product)}
          labels={{
            // Gabarito com {number}: função não atravessa o limite servidor→cliente.
            viewVideo: tpg('viewVideo', { number: '{number}', name: product.name }),
            videoAlt: tpg('videoAlt', { name: product.name }),
          }}
        />

        <div className="flex flex-col gap-5">
          <div className="flex flex-col gap-2">
            <span className="text-xs uppercase tracking-caps-wide text-primary">
              {tc(`categories.${product.category}`)}
            </span>
            <h1 className="font-serif text-3xl text-foreground text-balance md:text-4xl">
              {product.name}
            </h1>
          </div>

          <div className="flex items-end gap-3">
            <span className="font-serif text-3xl text-foreground">
              {formatCurrency(
                hasDiscount ? product.discountPrice! : product.price,
              )}
            </span>
            {hasDiscount && (
              <>
                <span className="text-lg text-muted-foreground line-through">
                  {formatCurrency(product.price)}
                </span>
                <Badge variant="dourado">{tpg('offer')}</Badge>
              </>
            )}
          </div>

          <p className="text-pretty leading-relaxed text-muted-foreground">
            {product.description}
          </p>

          <div className="mt-2">
            <ProductPurchase
              product={product}
              labels={purchaseLabelsFrom(tp)}
              stockLabel={tpg('inStock', { count: product.stock })}
              buyBarLabel={tpg('buyBar')}
            />
          </div>

          <ul className="mt-2 flex flex-col gap-2 border-t border-border pt-5 text-sm text-muted-foreground">
            <li>{tpg('sameDay')}</li>
            <li>{tpg('fresh')}</li>
            <li>{tpg('card')}</li>
          </ul>
        </div>
      </div>

      <ProductReviews productId={product.id} labels={reviewLabels} />

      {related.length > 0 && (
        <section className="mt-20">
          <SectionHeading
            align="left"
            eyebrow={tpg('relatedEyebrow')}
            title={tpg('related')}
          />
          <div className="mt-8">
            <ProductGrid products={related} />
          </div>
        </section>
      )}
    </div>
  )
}
