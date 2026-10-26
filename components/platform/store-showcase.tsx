'use client'

import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { ArrowLeft, ArrowRight, ArrowUpRight } from 'lucide-react'
import { SmartImage } from '@/components/ui/smart-image'
import { cn } from '@/lib/utils'
import type { ShowcaseItem } from '@/types/showcase'

/**
 * Vitrines reais na landing da plataforma — o cliente vê exemplos de lojas
 * criadas antes de assinar. Curado pelo superadmin.
 *
 * Cada item é uma "janela de loja": moldura em painel, cabeçalho com o nome
 * da floricultura e a captura embaixo. A primeira vitrine é maior. Com mais
 * de duas, a fila rola por scroll-snap e as setas empurram uma "página".
 *
 * Imagem que não carrega (objeto ausente no CDN) vira um painel com o nome
 * da loja — nunca o texto alternativo solto num quadro vazio.
 */
export function StoreShowcase({
  items,
  labels,
}: {
  items: ShowcaseItem[]
  /** Resolvidos no servidor — este componente é client (rolagem e fallback). */
  labels: {
    title: string
    heading: ReactNode
    previous: string
    next: string
    visit: string
    empty: string
  }
}) {
  const trackRef = useRef<HTMLUListElement>(null)
  const [failed, setFailed] = useState<ReadonlySet<string>>(new Set())
  const scrollable = items.length > 2

  // Uma imagem que falhou ANTES da hidratação não chega ao `onError` do
  // React: confere na montagem o que já terminou de carregar sem pixels.
  useEffect(() => {
    const dead = [
      ...(trackRef.current?.querySelectorAll<HTMLImageElement>(
        'li[data-id] img',
      ) ?? []),
    ]
      .filter((img) => img.complete && img.naturalWidth === 0)
      .map((img) => img.closest('li')?.dataset.id)
      .filter((id): id is string => Boolean(id))
    if (dead.length) setFailed((prev) => new Set([...prev, ...dead]))
  }, [])

  function scrollByPage(dir: -1 | 1) {
    const el = trackRef.current
    if (!el) return
    el.scrollBy({ left: dir * el.clientWidth * 0.9, behavior: 'smooth' })
  }

  if (items.length === 0) return null

  return (
    <section className="mx-auto w-full max-w-7xl px-5 py-14 md:px-12 md:py-[5.3rem]">
      <div className="mb-7 flex flex-col gap-5 md:mb-10 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="mb-4 text-[0.6875rem] font-bold uppercase tracking-[0.16em]">
            {labels.title}
          </p>
          <h2 className="max-w-[40rem] font-heading text-[clamp(2rem,3.1vw,2.75rem)] text-balance">
            {labels.heading}
          </h2>
        </div>
        {scrollable && (
          <div className="flex gap-2">
            {(
              [
                [-1, labels.previous, ArrowLeft],
                [1, labels.next, ArrowRight],
              ] as const
            ).map(([dir, label, Icon]) => (
              <button
                key={dir}
                type="button"
                onClick={() => scrollByPage(dir)}
                aria-label={label}
                className="grid size-11 place-items-center rounded-[var(--radius)] border border-border transition-colors hover:border-vinho hover:text-vinho"
              >
                <Icon className="size-4" />
              </button>
            ))}
          </div>
        )}
      </div>

      <ul
        ref={trackRef}
        className={cn(
          'gap-6 md:gap-[1.875rem]',
          scrollable
            ? 'flex snap-x snap-mandatory overflow-x-auto pb-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden'
            : 'grid md:grid-cols-[1.5fr_1fr]',
        )}
      >
        {items.map((item, index) => {
          const broken = !item.imageUrl || failed.has(item.id)
          return (
            <li
              key={item.id}
              data-id={item.id}
              className={cn(
                'flex flex-col',
                scrollable &&
                  cn(
                    'shrink-0 snap-start',
                    index === 0
                      ? 'w-[85%] md:w-[55%]'
                      : 'w-[75%] md:w-[38%]',
                  ),
              )}
            >
              <div className="flex-1 bg-secondary p-4 md:p-6">
                <div className="flex items-center justify-between bg-background px-4 py-3 font-heading text-xl">
                  {item.storeName}
                </div>
                <div className="relative aspect-[1.65] overflow-hidden bg-secondary">
                  {broken ? (
                    <p className="absolute inset-0 flex items-center px-6 text-sm">
                      {labels.empty}
                    </p>
                  ) : (
                    <SmartImage
                      src={item.imageUrl}
                      alt={`Vitrine da ${item.storeName}`}
                      fill
                      sizes="(max-width: 768px) 85vw, 45vw"
                      className="object-cover"
                      onError={() =>
                        setFailed((prev) => new Set(prev).add(item.id))
                      }
                    />
                  )}
                </div>
              </div>
              <div className="flex justify-between gap-3 py-[1.125rem] text-sm">
                <span className="font-semibold">{item.storeName}</span>
                {item.url && (
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="inline-flex items-center gap-1 font-semibold underline underline-offset-[5px] hover:text-vinho"
                  >
                    {labels.visit}
                    <ArrowUpRight aria-hidden className="size-3.5" />
                    <span className="sr-only">: {item.storeName}</span>
                  </a>
                )}
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
