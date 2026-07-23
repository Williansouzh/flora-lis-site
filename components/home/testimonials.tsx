import { Star } from 'lucide-react'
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

const DEFAULT_QUOTE =
  'Encomendei um arranjo de última hora, num sábado, e mesmo assim entregaram no mesmo dia. Minha mãe se emocionou — e as flores duraram duas semanas.'

export function Testimonials({
  quote,
  author = 'Mariana Costa',
  location = 'Cliente desde 2021',
}: TestimonialsProps) {
  return (
    <section className="bg-creme-escuro py-32 md:py-40">
      <ScrollReveal className="mx-auto flex max-w-3xl flex-col items-center px-6 text-center md:px-12">
        <div
          className="flex gap-1.5"
          role="img"
          aria-label="Avaliação: 5 de 5 estrelas"
        >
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
          {quote?.trim() || DEFAULT_QUOTE}
        </blockquote>

        <footer className="mt-10 text-[0.6875rem] font-medium uppercase tracking-[0.15em] text-texto">
          {author}
          {location && (
            <span className="font-normal text-texto-suave"> · {location}</span>
          )}
        </footer>
      </ScrollReveal>
    </section>
  )
}
