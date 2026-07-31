import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { SmartImage } from '@/components/ui/smart-image'
import { ScrollReveal } from '@/components/ui/scroll-reveal'
import type { CollectionsLayout } from '@/types/settings'

/**
 * Coleções em cards altos. Descrição e link só surgem no hover — no toque, onde
 * não há hover, `focus-within` cumpre o mesmo papel via teclado e o card inteiro
 * é clicável de qualquer forma.
 *
 * `layout` (painel Aparência): `grid` = três colunas iguais coladas por 1px;
 * `accordion` = sanfona horizontal (desktop) em que a coluna sob o mouse expande
 * e as outras recuam. No mobile a sanfona vira pilha — hover não existe no toque.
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

type Collection = (typeof COLLECTIONS)[number]

/** Miolo do card (foto + gradiente + textos) — reusado por grade e sanfona. */
function CollectionInner({ collection }: { collection: Collection }) {
  return (
    <>
      <SmartImage
        src={collection.image}
        alt={collection.label}
        fill
        sizes="(max-width: 768px) 100vw, 33vw"
        className="object-cover transition-all duration-[800ms] ease-editorial [filter:saturate(0.6)_contrast(1.1)] group-hover:scale-[1.08] group-hover:[filter:saturate(0.8)_contrast(1.1)]"
      />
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
    </>
  )
}

export function Collections({ layout = 'grid', images = [] }: { layout?: CollectionsLayout; images?: string[] }) {
  const collections = COLLECTIONS.map((collection, index) => ({
    ...collection,
    image: images[index] || collection.image,
  }))
  if (layout === 'accordion') {
    return (
      <section className="bg-background">
        {/* Mobile: pilha (sem hover). Desktop: sanfona flex — display no globals. */}
        <div className="collections-accordion gap-px bg-border">
          {collections.map((collection) => (
            <Link
              key={collection.label}
              href={collection.href}
              className="collections-accordion__item group relative flex aspect-[3/4] min-w-0 flex-col justify-end overflow-hidden bg-tinta md:aspect-auto"
            >
              <CollectionInner collection={collection} />
            </Link>
          ))}
        </div>
      </section>
    )
  }

  return (
    <section className="bg-background">
      <div className="grid gap-px bg-border md:grid-cols-3">
        {collections.map((collection, index) => (
          <ScrollReveal key={collection.label} delay={index * 120} variant="clip">
            <Link
              href={collection.href}
              className="group relative flex aspect-[3/4] flex-col justify-end overflow-hidden bg-tinta"
            >
              <CollectionInner collection={collection} />
            </Link>
          </ScrollReveal>
        ))}
      </div>
    </section>
  )
}
