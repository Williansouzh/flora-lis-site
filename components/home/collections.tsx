import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { SmartImage } from '@/components/ui/smart-image'
import { ScrollReveal } from '@/components/ui/scroll-reveal'

/**
 * Coleções em cards altos coladas por uma linha de 1px (o fundo aparecendo
 * entre eles). Descrição e link só surgem no hover — no toque, onde não há
 * hover, `focus-within` cumpre o mesmo papel via teclado e o card inteiro é
 * clicável de qualquer forma.
 */
const COLLECTIONS = [
  {
    number: '01',
    label: 'Romance',
    description: 'Rosas, peônias e lisianthus para declarações que não cabem em bilhete.',
    href: '/produtos?categoria=buques',
    image: '/images/products/romance-eterno.png',
  },
  {
    number: '02',
    label: 'Minimal',
    description: 'Linhas limpas e poucas espécies. Para quem diz muito com pouco.',
    href: '/produtos?categoria=arranjos',
    image: '/images/products/jardim-de-lis.png',
  },
  {
    number: '03',
    label: 'Eventos',
    description: 'Composições de grande porte para casamentos, salões e cerimônias.',
    href: '/produtos?categoria=presentes',
    image: '/images/products/caixa-encanto.png',
  },
]

export function Collections() {
  return (
    <section className="bg-background">
      <div className="grid gap-px bg-border md:grid-cols-3">
        {COLLECTIONS.map((collection, index) => (
          <ScrollReveal key={collection.label} delay={index * 120} variant="clip">
            <Link
              href={collection.href}
              className="group relative flex aspect-[3/4] flex-col justify-end overflow-hidden bg-tinta"
            >
              <SmartImage
                src={collection.image}
                alt={collection.label}
                fill
                sizes="(max-width: 768px) 100vw, 33vw"
                className="object-cover transition-all duration-[800ms] ease-editorial [filter:saturate(0.6)_contrast(1.1)] group-hover:scale-[1.08] group-hover:[filter:saturate(0.8)_contrast(1.1)]"
              />
              {/* Gradiente que segura o contraste do texto e escurece no hover. */}
              <span
                aria-hidden
                className="absolute inset-0 bg-gradient-to-t from-tinta via-tinta/60 to-transparent transition-opacity duration-[800ms] ease-editorial group-hover:from-tinta"
              />

              <div className="relative flex flex-col gap-3 p-8 md:p-10">
                <span className="font-heading text-lg italic text-dourado-claro/70">
                  {collection.number}
                </span>
                <h3 className="font-heading text-[clamp(1.5rem,3vw,2.25rem)] font-light text-creme">
                  {collection.label}
                </h3>

                {/*
                  Em dispositivos de toque não existe hover: o conteúdo nasce
                  visível. O efeito de revelar só vale onde há ponteiro fino.
                */}
                <div className="transition-all duration-500 ease-editorial [@media(hover:hover)]:translate-y-2.5 [@media(hover:hover)]:opacity-0 group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:translate-y-0 group-focus-visible:opacity-100">
                  <p className="max-w-xs text-xs leading-[1.8] text-creme/75">
                    {collection.description}
                  </p>
                  <span className="mt-4 inline-flex items-center gap-2 text-[0.6875rem] uppercase tracking-[0.15em] text-creme">
                    Explorar
                    <ArrowRight className="size-3.5" strokeWidth={1.5} />
                  </span>
                </div>
              </div>
            </Link>
          </ScrollReveal>
        ))}
      </div>
    </section>
  )
}
