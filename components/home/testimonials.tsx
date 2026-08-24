import { Star } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { ScrollReveal } from '@/components/ui/scroll-reveal'

/**
 * Depoimento único, em destaque. Um depoimento bem posto convence mais que
 * três em grade — e a home já é longa.
 *
 * O texto ainda é do template. Quando as avaliações moderadas virarem fonte
 * desta seção (`/admin/avaliacoes`), basta passar `quote`/`author` por prop.
 */
interface TestimonialsProps {
  quote?: string
  author?: string
  location?: string
}

export function Testimonials({ quote, author, location }: TestimonialsProps) {
  const t = useTranslations('storefront.home.testimonials')
  return (
    <section className="section-py bg-creme-escuro">
      <ScrollReveal className="mx-auto flex max-w-3xl flex-col items-center px-6 text-center md:px-12">
        <div className="flex gap-1.5" role="img" aria-label={t('rating')}>
          {Array.from({ length: 5 }, (_, i) => (
            <Star
              key={i}
              aria-hidden
              className="size-3.5 fill-dourado text-dourado"
              strokeWidth={1.5}
            />
          ))}
        </div>

        <blockquote className="mt-10 font-heading text-[clamp(1.375rem,3vw,2rem)] font-light italic leading-[1.45] text-texto text-balance">
          {quote?.trim() || t('quote')}
        </blockquote>

        <footer className="mt-10 text-[0.6875rem] font-medium uppercase tracking-[0.15em] text-texto">
          {author || t('author')}
          {(location || t('role')) && (
            <span className="font-normal text-texto-suave">
              {' · '}
              {location || t('role')}
            </span>
          )}
        </footer>
      </ScrollReveal>
    </section>
  )
}
