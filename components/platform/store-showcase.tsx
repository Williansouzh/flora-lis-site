'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { ArrowLeft, ArrowRight, ArrowUpRight } from 'lucide-react'
import { SmartImage } from '@/components/ui/smart-image'
import { PhoneFrame } from '@/components/platform/phone-frame'
import { cn } from '@/lib/utils'
import type { ShowcaseItem } from '@/types/showcase'

/**
 * Vitrines reais na landing da plataforma — o cliente vê exemplos de lojas
 * criadas antes de assinar. Curado pelo superadmin.
 *
 * Carrossel centrado: a loja da vez fica no meio e as vizinhas aparecem nas
 * bordas, chamando o próximo clique. Cada card mostra o print do desktop e,
 * quando há `mobileImageUrl`, um celular por cima com a versão mobile — o
 * visitante vê de uma vez que a loja funciona nas duas telas.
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
  const [active, setActive] = useState(0)
  const several = items.length > 1

  // Uma imagem que falhou ANTES da hidratação não chega ao `onError` do
  // React: confere na montagem o que já terminou de carregar sem pixels.
  useEffect(() => {
    const dead = [
      ...(trackRef.current?.querySelectorAll<HTMLImageElement>(
        'li[data-id] [data-desktop] img',
      ) ?? []),
    ]
      .filter((img) => img.complete && img.naturalWidth === 0)
      .map((img) => img.closest('li')?.dataset.id)
      .filter((id): id is string => Boolean(id))
    if (dead.length) setFailed((prev) => new Set([...prev, ...dead]))
  }, [])

  /** A loja da vez = o card cujo centro está mais perto do centro da faixa. */
  const syncActive = useCallback(() => {
    const track = trackRef.current
    if (!track) return
    const middle = track.scrollLeft + track.clientWidth / 2
    let best = 0
    let bestDistance = Infinity
    track.querySelectorAll<HTMLLIElement>(':scope > li').forEach((li, i) => {
      const distance = Math.abs(li.offsetLeft + li.offsetWidth / 2 - middle)
      if (distance < bestDistance) {
        bestDistance = distance
        best = i
      }
    })
    setActive(best)
  }, [])

  useEffect(() => {
    const track = trackRef.current
    if (!track) return
    let frame = 0
    const onScroll = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(syncActive)
    }
    track.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      cancelAnimationFrame(frame)
      track.removeEventListener('scroll', onScroll)
    }
  }, [syncActive])

  function goTo(index: number) {
    const track = trackRef.current
    const li = track?.querySelectorAll<HTMLLIElement>(':scope > li')[index]
    if (!track || !li) return
    track.scrollTo({
      left: li.offsetLeft - (track.clientWidth - li.offsetWidth) / 2,
      behavior: 'smooth',
    })
  }

  if (items.length === 0) return null

  return (
    <section className="w-full py-14 md:py-[5.3rem]">
      <div className="mx-auto mb-7 flex max-w-7xl flex-col gap-5 px-5 md:mb-10 md:flex-row md:items-end md:justify-between md:px-12">
        <div>
          <p className="mb-4 text-[0.6875rem] font-bold uppercase tracking-[0.16em]">
            {labels.title}
          </p>
          <h2 className="max-w-[40rem] font-heading text-[clamp(2rem,3.1vw,2.75rem)] text-balance">
            {labels.heading}
          </h2>
        </div>
        {several && (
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
                onClick={() =>
                  goTo(Math.min(items.length - 1, Math.max(0, active + dir)))
                }
                disabled={dir === -1 ? active === 0 : active === items.length - 1}
                aria-label={label}
                className="grid size-11 place-items-center rounded-[var(--radius)] border border-border transition-colors hover:border-vinho hover:text-vinho disabled:opacity-40 disabled:hover:border-border disabled:hover:text-inherit"
              >
                <Icon className="size-4" />
              </button>
            ))}
          </div>
        )}
      </div>

      {/*
        O respiro lateral da faixa (metade do que sobra ao lado de um card)
        deixa a primeira e a última loja pararem no centro, como as demais.
      */}
      <ul
        ref={trackRef}
        // `relative` prende os absolutos dos cards (o `sr-only` do link) dentro
        // da faixa rolável. Sem ele, o texto oculto das lojas vizinhas ficava
        // ~1600px à direita e o celular reduzia a página inteira para caber.
        className={cn(
          'relative flex gap-5 md:gap-8',
          several
            ? 'snap-x snap-mandatory overflow-x-auto px-[7.5%] pb-4 [scrollbar-width:none] md:px-[calc((100%-min(58%,56rem))/2)] [&::-webkit-scrollbar]:hidden'
            : 'justify-center px-5',
        )}
      >
        {items.map((item, index) => {
          const broken = !item.imageUrl || failed.has(item.id)
          const current = index === active
          return (
            <li
              key={item.id}
              data-id={item.id}
              className={cn(
                'flex w-[85vw] shrink-0 snap-center flex-col md:w-[min(58vw,56rem)]',
                several &&
                  'transition-opacity duration-500 ease-editorial',
                several && !current && 'opacity-60',
              )}
              aria-current={current ? 'true' : undefined}
            >
              <div className="overflow-hidden rounded-xl border border-border bg-background shadow-[0_18px_50px_-24px_rgb(0_0_0/0.35)]">
                <div className="relative aspect-[1440/1350] overflow-hidden bg-secondary">
                  {broken ? (
                    <p className="absolute inset-0 flex items-center px-6 text-sm">
                      {labels.empty}
                    </p>
                  ) : (
                    <>
                      <div data-desktop className="absolute inset-0">
                        <SmartImage
                          src={item.imageUrl}
                          alt={`Loja ${item.storeName} no computador`}
                          fill
                          sizes="(max-width: 768px) 85vw, 60vw"
                          className="object-cover object-top"
                          onError={() =>
                            setFailed((prev) => new Set(prev).add(item.id))
                          }
                        />
                      </div>
                      {item.mobileImageUrl && (
                        <PhoneFrame
                          src={item.mobileImageUrl}
                          alt={`Loja ${item.storeName} no celular`}
                        />
                      )}
                    </>
                  )}
                </div>
                <div className="flex items-center justify-between gap-3 px-5 py-4 md:px-6 md:py-5">
                  <span className="font-heading text-xl md:text-2xl">
                    {item.storeName}
                  </span>
                  {item.url && (
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noreferrer noopener"
                      tabIndex={several && !current ? -1 : undefined}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-vinho px-4 py-2 text-sm font-semibold text-creme transition-opacity hover:opacity-85"
                    >
                      {labels.visit}
                      <ArrowUpRight aria-hidden className="size-3.5" />
                      <span className="sr-only">: {item.storeName}</span>
                    </a>
                  )}
                </div>
              </div>
            </li>
          )
        })}
      </ul>

      {several && (
        <div className="mt-6 flex justify-center gap-2">
          {items.map((item, index) => (
            <button
              key={item.id}
              type="button"
              onClick={() => goTo(index)}
              aria-label={item.storeName}
              aria-current={index === active ? 'true' : undefined}
              className="grid size-6 place-items-center"
            >
              <span
                className={cn(
                  'block size-2.5 rounded-full transition-colors',
                  index === active ? 'bg-vinho' : 'bg-vinho/25',
                )}
              />
            </button>
          ))}
        </div>
      )}
    </section>
  )
}
