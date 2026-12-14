import { ArrowRight } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { LocaleLink } from '@/components/i18n/locale-link'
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
/*
 * O que NÃO muda com o idioma: numeração, link e foto padrão. Rótulo e
 * descrição vêm do catálogo.
 */
const COLLECTIONS = [
  {
    key: 'romance',
    number: '01',
    href: '/produtos?categoria=buques',
    image: '/images/products/romance-eterno.png',
  },
  {
    key: 'minimal',
    number: '02',
    href: '/produtos?categoria=arranjos',
    image: '/images/products/jardim-de-lis.png',
  },
  {
    key: 'events',
    number: '03',
    href: '/produtos?categoria=presentes',
    image: '/images/products/caixa-encanto.png',
  },
] as const

interface Collection {
  number: string
  href: string
  image: string
  label: string
  description: string
}

/** Miolo do card (foto + gradiente + textos) — reusado por grade e sanfona. */
function CollectionInner({
  collection,
  explore,
}: {
  collection: Collection
  explore: string
}) {
  return (
    <>
      <SmartImage
        src={collection.image}
        alt={collection.label}
        fill
        sizes="(max-width: 768px) 100vw, 33vw"
        className="zoom-settle object-cover transition-[scale,filter] duration-[800ms] ease-editorial [filter:saturate(0.6)_contrast(1.1)] group-hover:scale-[1.08] group-hover:[filter:saturate(0.8)_contrast(1.1)]"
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
        <div className="transition-[opacity,translate] duration-500 ease-editorial [@media(hover:hover)]:translate-y-2.5 [@media(hover:hover)]:opacity-0 group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:translate-y-0 group-focus-visible:opacity-100">
          <p className="max-w-xs text-xs leading-prose text-creme/75">
            {collection.description}
          </p>
          <span className="mt-4 inline-flex items-center gap-2 text-micro uppercase tracking-caps text-creme">
            {explore}
            <ArrowRight className="size-3.5" strokeWidth={1.5} />
          </span>
        </div>
      </div>
    </>
  )
}

export function Collections({
  layout = 'grid',
  images = [],
}: {
  layout?: CollectionsLayout
  images?: string[]
}) {
  const t = useTranslations('storefront.home.collections')
  const explore = t('explore')
  const collections: Collection[] = COLLECTIONS.map((collection, index) => ({
    number: collection.number,
    href: collection.href,
    image: images[index] || collection.image,
    label: t(`${collection.key}.label`),
    description: t(`${collection.key}.description`),
  }))
  if (layout === 'accordion') {
    return (
      <section className="bg-background">
        {/* Mobile: pilha (sem hover). Desktop: sanfona flex — display no globals. */}
        <div className="collections-accordion gap-px bg-border">
          {collections.map((collection) => (
            <LocaleLink
              key={collection.label}
              href={collection.href}
              className="collections-accordion__item group relative flex aspect-[3/4] min-w-0 flex-col justify-end overflow-hidden bg-tinta md:aspect-auto"
            >
              <CollectionInner collection={collection} explore={explore} />
            </LocaleLink>
          ))}
        </div>
      </section>
    )
  }

  return (
    <section className="bg-background">
      <div className="grid gap-px bg-border md:grid-cols-3">
        {collections.map((collection, index) => (
          <ScrollReveal
            key={collection.label}
            delay={index * 120}
            variant="clip"
          >
            <LocaleLink
              href={collection.href}
              className="group relative flex aspect-[3/4] flex-col justify-end overflow-hidden bg-tinta"
            >
              <CollectionInner collection={collection} explore={explore} />
            </LocaleLink>
          </ScrollReveal>
        ))}
      </div>
    </section>
  )
}
