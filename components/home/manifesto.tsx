import { useTranslations } from 'next-intl'
import { ScrollMarquee } from '@/components/ui/scroll-marquee'
import { ScrollReveal } from '@/components/ui/scroll-reveal'

interface ManifestoProps {
  /** Frase de marca da loja (painel Aparência → tagline). */
  quote?: string
  /** Assinatura sob a citação — o nome da loja. */
  author?: string
  /** Frase curta da loja; vira a segunda linha da faixa de tipografia. */
  tagline?: string
}

/**
 * Respiro entre o hero e o catálogo: o nome da loja em tipografia gigante que
 * corre com a rolagem e, abaixo, uma única frase que se acende palavra a
 * palavra enquanto a página sobe. Serve de pausa editorial e de declaração de
 * marca.
 *
 * A faixa só aparece com o nome da loja. O acendimento (`.statement-word`,
 * em globals.css) usa `animation-timeline: view()` onde há suporte; no resto a
 * frase aparece inteira.
 */
export function Manifesto({ quote, author, tagline }: ManifestoProps) {
  const t = useTranslations('storefront.home.manifesto')
  const text = quote?.trim() || t('text')
  const words = text.split(/\s+/)
  const name = author?.trim()
  return (
    <section className="bg-background">
      {name && (
        <ScrollMarquee
          label={name}
          lines={tagline?.trim() ? [[name], [tagline.trim()]] : [[name]]}
        />
      )}
      <div className="section-py">
        <ScrollReveal className="mx-auto flex max-w-3xl flex-col items-center px-6 text-center md:px-12">
          <span aria-hidden className="mb-10 block h-px w-10 bg-vinho" />
          <blockquote className="font-heading text-[clamp(1.75rem,4vw,2.75rem)] font-light italic leading-[1.35] text-texto text-balance">
            {words.map((w, i) => (
              <span
                key={`${w}-${i}`}
                className="statement-word"
                style={{ ['--i' as string]: i, ['--n' as string]: words.length }}
              >
                {w}
                {i < words.length - 1 ? ' ' : ''}
              </span>
            ))}
          </blockquote>
          {author && (
            <p className="mt-10 text-nano font-medium uppercase tracking-caps-xwide text-texto">
              {author}
            </p>
          )}
        </ScrollReveal>
      </div>
    </section>
  )
}
