import { ScrollReveal } from '@/components/ui/scroll-reveal'

interface ManifestoProps {
  /** Frase de marca da loja (painel Aparência → tagline). */
  quote?: string
  /** Assinatura sob a citação — o nome da loja. */
  author?: string
}

const DEFAULT_QUOTE =
  'Não vendemos flores. Traduzimos o que não cabe em palavras — e entregamos na porta de quem precisa ouvir.'

/**
 * Respiro entre o hero e o catálogo: uma única frase, centralizada, em corpo
 * grande. Serve de pausa editorial e de declaração de marca.
 */
export function Manifesto({ quote, author }: ManifestoProps) {
  return (
    <section className="bg-background py-32 md:py-40">
      <ScrollReveal className="mx-auto flex max-w-3xl flex-col items-center px-6 text-center md:px-12">
        <span aria-hidden className="mb-10 block h-px w-10 bg-vinho" />
        <blockquote className="font-heading text-[clamp(1.75rem,4vw,2.75rem)] font-light italic leading-[1.35] text-texto text-balance">
          {quote?.trim() || DEFAULT_QUOTE}
        </blockquote>
        {author && (
          <p className="mt-10 text-[0.625rem] font-medium uppercase tracking-[0.3em] text-texto-suave">
            {author}
          </p>
        )}
      </ScrollReveal>
    </section>
  )
}
