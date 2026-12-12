import { ArrowRight } from 'lucide-react'
import { LocaleLink } from '@/components/i18n/locale-link'
import type { Product } from '@/types/product'
import { ProductCard } from '@/components/products/product-card'
import { ScrollReveal } from '@/components/ui/scroll-reveal'
import { useTranslations } from 'next-intl'

export function FeaturedProducts({ products }: { products: Product[] }) {
  const tc = useTranslations('products')
  const t = useTranslations('storefront.home.featured')
  if (products.length === 0) return null

  return (
    <section className="section-py bg-background">
      <div className="mx-auto max-w-7xl px-6 md:px-12">
        <ScrollReveal className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div className="flex flex-col gap-5">
            <span className="eyebrow text-vinho">{t('eyebrow')}</span>
            <h2 className="font-heading text-[clamp(2rem,4.5vw,3.25rem)] font-light text-texto text-balance">
              {t.rich('title', {
                em: (chunks) => <em className="italic text-vinho">{chunks}</em>,
              })}
            </h2>
            <p className="max-w-md text-sm leading-[1.8] text-muted-foreground text-pretty">
              {t('subtitle')}
            </p>
          </div>

          <LocaleLink
            href="/produtos"
            className="link-underline inline-flex shrink-0 items-center gap-2 self-start text-[0.6875rem] uppercase tracking-[0.15em] text-texto transition-colors duration-300 ease-editorial hover:text-vinho md:self-auto"
          >
            {t('seeAll')}
            <ArrowRight className="size-3.5" strokeWidth={1.5} />
          </LocaleLink>
        </ScrollReveal>

        <ul className="product-grid mt-12 gap-x-3.5 gap-y-8 sm:mt-16 sm:gap-x-8 sm:gap-y-14">
          {products.map((product, index) => (
            <ScrollReveal as="li" key={product.id} delay={index * 100}>
              <ProductCard
                categoryLabel={tc(`categories.${product.category}`)}
                product={product}
                priority={index < 2}
                showFeaturedBadge={false}
              />
            </ScrollReveal>
          ))}
        </ul>
      </div>
    </section>
  )
}
