'use client'

import { useRef } from 'react'
import type { ReactNode } from 'react'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { SmartImage } from '@/components/ui/smart-image'
import type { ShowcaseItem } from '@/types/showcase'

/**
 * Carrossel de vitrines reais na landing da plataforma — o cliente vê exemplos
 * de lojas criadas antes de assinar. Curado pelo superadmin. Rola por
 * scroll-snap; as setas empurram uma "página".
 */
export function StoreShowcase({
  items,
  labels,
}: {
  items: ShowcaseItem[]
  /** Resolvidos no servidor — este componente é client (rolagem com setas). */
  labels: {
    title: string
    heading: ReactNode
    previous: string
    next: string
  }
}) {
  const trackRef = useRef<HTMLUListElement>(null)

  function scrollByPage(dir: -1 | 1) {
    const el = trackRef.current
    if (!el) return
    el.scrollBy({ left: dir * el.clientWidth * 0.9, behavior: 'smooth' })
  }

  if (items.length === 0) return null

  return (
    <section className="border-y border-border bg-background py-20 md:py-28">
      <div className="mx-auto max-w-7xl px-6 md:px-12">
        <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
          <div className="flex flex-col gap-4">
            <span className="eyebrow text-vinho">{labels.title}</span>
            <h2 className="font-heading text-[clamp(2rem,4.5vw,3rem)] font-light text-texto text-balance">
              {labels.heading}
            </h2>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => scrollByPage(-1)}
              aria-label={labels.previous}
              className="grid size-10 place-items-center rounded-full border border-border text-texto transition-colors hover:border-vinho hover:text-vinho"
            >
              <ArrowLeft className="size-4" />
            </button>
            <button
              type="button"
              onClick={() => scrollByPage(1)}
              aria-label={labels.next}
              className="grid size-10 place-items-center rounded-full border border-border text-texto transition-colors hover:border-vinho hover:text-vinho"
            >
              <ArrowRight className="size-4" />
            </button>
          </div>
        </div>

        <ul
          ref={trackRef}
          className="mt-12 flex snap-x snap-mandatory gap-6 overflow-x-auto pb-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {items.map((item) => {
            const card = (
              <>
                <div className="relative aspect-[4/3] overflow-hidden bg-secondary">
                  <SmartImage
                    src={item.imageUrl}
                    alt={`Vitrine da ${item.storeName}`}
                    fill
                    sizes="(max-width: 768px) 80vw, 30vw"
                    className="object-cover transition-transform duration-500 ease-editorial group-hover:scale-[1.03]"
                  />
                </div>
                <p className="px-1 pt-4 text-sm font-medium text-texto">
                  {item.storeName}
                </p>
              </>
            )
            return (
              <li
                key={item.id}
                className="w-[80%] shrink-0 snap-start sm:w-[45%] lg:w-[30%]"
              >
                {item.url ? (
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="group block"
                  >
                    {card}
                  </a>
                ) : (
                  <div className="group">{card}</div>
                )}
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}
