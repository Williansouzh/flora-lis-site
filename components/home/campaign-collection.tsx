import { ArrowRight } from 'lucide-react'
import { LocaleLink } from '@/components/i18n/locale-link'
import type { Product } from '@/types/product'
import { ProductCard } from '@/components/products/product-card'
import { ScrollReveal } from '@/components/ui/scroll-reveal'
import { useTranslations } from 'next-intl'

/**
 * Coleção curada da campanha ativa. Usa o accent (dourado) já sobreposto pela
 * cor da campanha via StoreThemeStyle, então herda a paleta sazonal.
 */
export function CampaignCollection({
  title,
  products,
  href,
}: {
  title: string
  products: Product[]
  href?: string
}) {
  const tc = useTranslations('products')
  const t = useTranslations('storefront.home.campaign')
  if (products.length === 0) return null
  const heading = title.trim() || t('imageAlt')

  return (
    <section className="section-py bg-secondary">
      <div className="mx-auto max-w-7xl px-6 md:px-12">
        <ScrollReveal className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div className="flex flex-col gap-5">
            {/*
              text-vinho, não text-dourado: é a convenção de TODO eyebrow
              sobre fundo claro no projeto (hero padrão, destaques, arranjo do
              dia). O dourado é pensado para ícones/acentos e, em texto de
              10px sobre bg-secondary, fica abaixo de 4.5:1 — falha WCAG AA
              com QUALQUER accentColor de campanha, não só uma cor específica.
            */}
            <span className="eyebrow text-vinho">{t('eyebrow')}</span>
            <h2 className="font-heading text-[clamp(2rem,4.5vw,3.25rem)] font-light text-texto text-balance">
              {heading}
            </h2>
          </div>
          {href && (
            <LocaleLink
              href={href}
              className="link-underline inline-flex shrink-0 items-center gap-2 self-start text-[0.6875rem] uppercase tracking-[0.15em] text-texto transition-colors duration-300 ease-editorial hover:text-vinho md:self-auto"
            >
              Ver a campanha
              <ArrowRight className="size-3.5" strokeWidth={1.5} />
            </LocaleLink>
          )}
        </ScrollReveal>

        <ul className="product-grid mt-16 gap-x-8 gap-y-14">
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
