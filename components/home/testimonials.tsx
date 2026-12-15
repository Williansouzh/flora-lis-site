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
      <ScrollReveal className="mx-auto flex max-w-3xl flex-col items-start px-6 text-left md:items-center md:px-12 md:text-center">
        <blockquote className="font-heading text-[clamp(1.375rem,3vw,2rem)] font-light italic leading-[1.45] text-texto text-balance">
          {quote?.trim() || t('quote')}
        </blockquote>

        <footer className="mt-10 text-micro font-medium uppercase tracking-caps text-texto">
          {author || t('author')}
          {(location || t('role')) && (
            <span className="font-normal text-texto">
              {' · '}
              {location || t('role')}
            </span>
          )}
        </footer>
      </ScrollReveal>
    </section>
  )
}
