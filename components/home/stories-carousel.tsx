'use client'

import { useRef } from 'react'
import { STORY_KEYS, type StoriesLabels } from '@/lib/i18n/stories-labels'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { SectionHeading } from '@/components/shared/section-heading'
import { SmartImage } from '@/components/ui/smart-image'
import type { StoriesLayout } from '@/types/settings'

interface Story {
  id: string
  title: string
  image: string
  caption: string
}

/* Só a foto padrão fica aqui — título e legenda vêm do catálogo. */
const STORY_IMAGES = [
  '/images/products/romance-eterno.png',
  '/images/products/arranjo-aurora.png',
  '/images/products/buque-primavera.png',
  '/images/products/coroa-serena.png',
  '/images/products/jardim-de-lis.png',
]

/** Um card de história — reusado pelo carrossel e pela esteira. */
function StoryFigure({
  story,
  hidden = false,
}: {
  story: Story
  hidden?: boolean
}) {
  return (
    <figure
      aria-hidden={hidden || undefined}
      className="relative aspect-[3/4] w-64 flex-none snap-start overflow-hidden rounded-xl"
    >
      <SmartImage
        src={story.image || '/placeholder.svg'}
        alt={hidden ? '' : story.title}
        fill
        sizes="256px"
        className="object-cover"
      />
      <figcaption className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-foreground/80 to-transparent p-4">
        <p className="font-serif text-lg text-background">{story.title}</p>
        <p className="text-sm text-background/80">{story.caption}</p>
      </figcaption>
    </figure>
  )
}

/**
 * `storeName` vem do tenant: o título desta seção citava "Flora & Lis" fixo,
 * o que fazia TODAS as lojas do SaaS anunciarem a marca de outra floricultura.
 *
 * `layout` (painel Aparência): `carousel` = rolagem manual com setas (controle
 * do visitante); `marquee` = esteira contínua e lenta que pausa no hover. A
 * esteira duplica os itens para o loop não "pular"; a 2ª cópia é aria-hidden.
 */
export function StoriesCarousel({
  layout = 'carousel',
  images = [],
  labels,
}: {
  labels: StoriesLabels
  layout?: StoriesLayout
  images?: string[]
}) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const isMarquee = layout === 'marquee'
  const stories: Story[] = STORY_KEYS.map((key, index) => ({
    id: key,
    image: images[index] || STORY_IMAGES[index],
    title: labels.items[key].title,
    caption: labels.items[key].description,
  }))

  const scroll = (direction: 'left' | 'right') => {
    const el = scrollRef.current
    if (!el) return
    const amount = el.clientWidth * 0.8
    el.scrollBy({
      left: direction === 'left' ? -amount : amount,
      behavior: 'smooth',
    })
  }

  return (
    <section className="bg-background section-py">
      <div className="mx-auto max-w-7xl px-6 md:px-12">
        <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <SectionHeading
            align="left"
            eyebrow={labels.eyebrow}
            title={labels.title}
            description={labels.description}
          />
          {!isMarquee && (
            <div className="hidden gap-2 md:flex">
              <button
                type="button"
                onClick={() => scroll('left')}
                aria-label={labels.previous}
                className="flex size-11 items-center justify-center rounded-full border border-border text-foreground transition-colors hover:bg-secondary"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => scroll('right')}
                aria-label={labels.next}
                className="flex size-11 items-center justify-center rounded-full border border-border text-foreground transition-colors hover:bg-secondary"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </div>
          )}
        </div>
      </div>

      {isMarquee ? (
        <div
          className="stories-marquee mt-8 overflow-hidden max-md:overflow-x-auto max-md:overscroll-x-contain"
          role="region"
          aria-label={labels.carousel}
        >
          <div className="stories-marquee__track flex w-max gap-4 pl-6 max-md:[animation:none]! md:pl-12">
            {stories.map((story) => (
              <StoryFigure key={story.id} story={story} />
            ))}
            {stories.map((story) => (
              <StoryFigure key={`dup-${story.id}`} story={story} hidden />
            ))}
          </div>
        </div>
      ) : (
        <div className="mx-auto max-w-7xl md:px-12">
          <div
            ref={scrollRef}
            tabIndex={0}
            role="region"
            aria-label={labels.carousel}
            className="mt-8 flex snap-x snap-mandatory scroll-px-6 gap-4 overflow-x-auto overscroll-x-contain px-6 pb-4 md:scroll-px-0 md:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {stories.map((story) => (
              <StoryFigure key={story.id} story={story} />
            ))}
          </div>
        </div>
      )}
    </section>
  )
}
