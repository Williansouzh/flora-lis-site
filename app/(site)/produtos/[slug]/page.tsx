import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ChevronRight } from 'lucide-react'
import { productRepository } from '@/lib/repositories'
import { formatCurrency } from '@/lib/utils/format'
import { CATEGORY_LABELS } from '@/lib/constants'
import { SmartImage } from '@/components/ui/smart-image'
import { Badge } from '@/components/ui/badge'
import { ProductPurchase } from '@/components/products/product-purchase'
import { ProductGrid } from '@/components/products/product-grid'
import { SectionHeading } from '@/components/shared/section-heading'
import { ProductReviews } from '@/components/site/product-reviews'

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
  const { slug } = await params
  const product = await productRepository.findBySlug(slug)
  if (!product || !product.isActive) notFound()

  const related = (
    await productRepository.findAll({ onlyActive: true, category: product.category }).catch(() => [])
  )
    .filter((p) => p.id !== product.id)
    .slice(0, 4)

  const hasDiscount =
    typeof product.discountPrice === 'number' && product.discountPrice < product.price

  const BASE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://floraelis.com.br'
  const effectivePrice = (product.discountPrice ?? product.price) / 100

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    description: product.description,
    image: product.images[0] ? `${BASE_URL}${product.images[0]}` : undefined,
    offers: {
      '@type': 'Offer',
      price: effectivePrice.toFixed(2),
      priceCurrency: 'BRL',
      availability: product.stock > 0
        ? 'https://schema.org/InStock'
        : 'https://schema.org/OutOfStock',
      url: `${BASE_URL}/produtos/${product.slug}`,
    },
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 md:px-6 md:py-12">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <nav aria-label="Trilha de navegação" className="mb-6 flex items-center gap-1 text-sm text-muted-foreground">
        <Link href="/" className="hover:text-foreground">Início</Link>
        <ChevronRight className="size-3.5" />
        <Link href="/produtos" className="hover:text-foreground">Produtos</Link>
        <ChevronRight className="size-3.5" />
        <span className="text-foreground">{product.name}</span>
      </nav>

      <div className="grid gap-8 md:grid-cols-2 md:gap-12">
        <div className="relative aspect-square overflow-hidden rounded-2xl bg-muted">
          <SmartImage
            src={product.images[0] || '/placeholder.svg'}
            alt={product.name}
            fill
            priority
            sizes="(max-width: 768px) 100vw, 50vw"
            className="object-cover"
          />
          {product.stock === 0 && (
            <div className="absolute inset-0 flex items-center justify-center bg-background/60">
              <span className="rounded-full bg-foreground px-5 py-2 text-sm font-medium text-background">
                Esgotado
              </span>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-5">
          <div className="flex flex-col gap-2">
            <span className="text-xs uppercase tracking-[0.2em] text-primary">
              {CATEGORY_LABELS[product.category]}
            </span>
            <h1 className="font-serif text-3xl text-foreground text-balance md:text-4xl">
              {product.name}
            </h1>
          </div>

          <div className="flex items-end gap-3">
            <span className="font-serif text-3xl text-foreground">
              {formatCurrency(hasDiscount ? product.discountPrice! : product.price)}
            </span>
            {hasDiscount && (
              <>
                <span className="text-lg text-muted-foreground line-through">
                  {formatCurrency(product.price)}
                </span>
                <Badge variant="dourado">Oferta</Badge>
              </>
            )}
          </div>

          <p className="text-pretty leading-relaxed text-muted-foreground">
            {product.description}
          </p>

          <div className="mt-2">
            <ProductPurchase product={product} />
          </div>

          <ul className="mt-2 flex flex-col gap-2 border-t border-border pt-5 text-sm text-muted-foreground">
            <li>Entrega no mesmo dia para pedidos até as 15h</li>
            <li>Flores fresquíssimas montadas à mão</li>
            <li>Cartão personalizado incluso</li>
          </ul>
        </div>
      </div>

      <ProductReviews productId={product.id} />

      {related.length > 0 && (
        <section className="mt-20">
          <SectionHeading align="left" eyebrow="Você também vai amar" title="Produtos relacionados" />
          <div className="mt-8">
            <ProductGrid products={related} />
          </div>
        </section>
      )}
    </div>
  )
}
