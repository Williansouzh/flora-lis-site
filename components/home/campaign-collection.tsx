import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import type { Product } from '@/types/product'
import { ProductCard } from '@/components/products/product-card'
import { ScrollReveal } from '@/components/ui/scroll-reveal'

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
  if (products.length === 0) return null
  const heading = title.trim() || 'Coleção da campanha'

  return (
    <section className="bg-secondary py-28 md:py-36">
      <div className="mx-auto max-w-7xl px-6 md:px-12">
        <ScrollReveal className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div className="flex flex-col gap-5">
            <span className="eyebrow text-dourado">Campanha</span>
            <h2 className="font-heading text-[clamp(2rem,4.5vw,3.25rem)] font-light text-texto text-balance">
              {heading}
            </h2>
          </div>
          {href && (
            <Link
              href={href}
              className="link-underline inline-flex shrink-0 items-center gap-2 self-start text-[0.6875rem] uppercase tracking-[0.15em] text-texto transition-colors duration-300 ease-editorial hover:text-vinho md:self-auto"
            >
              Ver a campanha
              <ArrowRight className="size-3.5" strokeWidth={1.5} />
            </Link>
          )}
        </ScrollReveal>

        <ul className="mt-16 grid gap-x-8 gap-y-14 md:grid-cols-2 lg:grid-cols-4">
          {products.map((product, index) => (
            <ScrollReveal as="li" key={product.id} delay={index * 100}>
              <ProductCard product={product} priority={index < 2} showFeaturedBadge={false} />
            </ScrollReveal>
          ))}
        </ul>
      </div>
    </section>
  )
}
