'use client'

import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { LocaleLink } from '@/components/i18n/locale-link'
import { SmartImage } from '@/components/ui/smart-image'
import { PetalField } from '@/components/ui/petal-field'
import type { FlowerSlideData } from '@/lib/flower-slides'
import { motionLevelOf, prefersReducedMotion } from '@/lib/petal-canvas'
import { cn } from '@/lib/utils'
import { FlowerAtmosphere, flowerGradient, flowerInkVars } from './flower-backdrop'

/** Tempo de cada buquê na tela, em ms. */
export const SLIDE_MS = 8000
/** Deslize mínimo (px) para virar de slide; abaixo disso é só toque. */
const SWIPE_PX = 48

export interface FlowerSlidesLabels {
  region: string
  prev: string
  next: string
  cta: string
  /** "Ver buquê 3 de 6", um por slide (já resolvido no servidor). */
  goTo: string[]
  /** "de R$ 189,00", um por slide com desconto (vazio sem desconto). */
  was: string[]
}

/**
 * Hero em tela cheia com um slide por buquê: nome, descrição, preço e botão,
 * sobre um palco que veste a cor do buquê (gradiente, luz e pétalas trocam a
 * cada slide). É a técnica do vídeo de referência, feita para vitrine real.
 *
 * Acessível: região de carrossel, um botão por slide, setas, teclado (← →) e
 * deslize no celular. Os slides fora de vista ficam `inert` (nem leitor de tela
 * nem Tab entram neles). Sem autoplay com `prefers-reduced-motion` ou com as
 * animações da loja desligadas, e ele para ao passar o mouse, focar um botão
 * ou esconder a aba.
 *
 * Mostrar o buquê: recorte (fundo transparente) flutua e projeta sombra; foto
 * comum entra numa moldura em arco, para nunca virar um retângulo solto.
 */
export function FlowerSlides({
  slides,
  heading,
  eyebrow,
  labels,
  underHeader,
}: {
  slides: FlowerSlideData[]
  /** O <h1> da página (título do banner), visível só para leitor de tela. */
  heading: string
  eyebrow?: string
  labels: FlowerSlidesLabels
  underHeader: boolean
}) {
  const [active, setActive] = useState(0)
  const [paused, setPaused] = useState(false)
  const [autoplay, setAutoplay] = useState(false)
  const rootRef = useRef<HTMLElement>(null)
  const drag = useRef<{ x: number; y: number } | null>(null)
  const many = slides.length > 1

  // Autoplay só depois de montar: precisa ler `data-motion` e a preferência do sistema.
  useEffect(() => {
    const el = rootRef.current
    if (!el || !many) return
    setAutoplay(!prefersReducedMotion() && motionLevelOf(el) === 'full')
  }, [many])

  useEffect(() => {
    if (!autoplay || paused) return
    const id = setTimeout(() => setActive((i) => (i + 1) % slides.length), SLIDE_MS)
    return () => clearTimeout(id)
  }, [autoplay, paused, active, slides.length])

  // Aba escondida: não gasta bateria trocando slide que ninguém vê.
  useEffect(() => {
    const onVisibility = () => setPaused(document.hidden)
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [])

  const go = useCallback(
    (delta: number) => setActive((i) => (i + delta + slides.length) % slides.length),
    [slides.length],
  )

  const current = slides[active]

  return (
    <section
      ref={rootRef}
      role="group"
      aria-roledescription={many ? 'carrossel' : undefined}
      aria-label={labels.region}
      data-flower-mode={current.theme.mode}
      data-flower-variant="slides"
      className={cn(
        'hero-typeset relative isolate touch-pan-y overflow-hidden',
        underHeader ? 'hero-overlap -mt-24 min-h-svh' : 'min-h-[calc(100svh-6rem)] border-b border-border',
      )}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(document.hidden)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(document.hidden)}
      onKeyDown={(e) => {
        if (!many) return
        if (e.key === 'ArrowRight') go(1)
        if (e.key === 'ArrowLeft') go(-1)
      }}
      onPointerDown={(e) => {
        if (e.pointerType === 'mouse') return
        drag.current = { x: e.clientX, y: e.clientY }
      }}
      onPointerUp={(e) => {
        const start = drag.current
        drag.current = null
        if (!start || !many) return
        const dx = e.clientX - start.x
        const dy = e.clientY - start.y
        if (Math.abs(dx) >= SWIPE_PX && Math.abs(dx) > Math.abs(dy)) go(dx < 0 ? 1 : -1)
      }}
      onPointerCancel={() => {
        drag.current = null
      }}
    >
      <h1 className="sr-only">{heading}</h1>

      {/* Cada slide é uma camada com o PRÓPRIO gradiente: gradiente não anima, opacidade sim. */}
      {slides.map((slide, i) => {
        const on = i === active
        const style = { background: flowerGradient(slide.theme), ...flowerInkVars(slide.theme) } as CSSProperties
        return (
          <div
            key={slide.id}
            aria-hidden={!on}
            {...(!on ? ({ inert: true } as object) : {})}
            data-active={on || undefined}
            className={cn(
              'flower-slide flex transition-opacity duration-700 ease-out motion-reduce:transition-none',
              on
                ? 'relative min-h-[inherit] w-full opacity-100'
                : 'pointer-events-none absolute inset-0 opacity-0',
            )}
            style={style}
          >
            <FlowerAtmosphere theme={slide.theme} petals={false} />

            <div
              className={cn(
                'relative z-10 mx-auto grid w-full max-w-7xl grid-rows-[minmax(28svh,1fr)_auto] gap-3 px-6 pb-24 sm:grid-rows-[minmax(34svh,1fr)_auto] md:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] md:grid-rows-1 md:items-center md:gap-8 md:px-12 md:pb-20',
                underHeader ? 'pt-24 md:pt-28' : 'pt-4 md:pt-8',
              )}
            >
              {/* Buquê */}
              <div className="relative min-h-[28svh] sm:min-h-[34svh] md:order-2 md:h-[min(40rem,76svh)]">
                {slide.cutout ? (
                  <div className={cn('absolute inset-0', on && 'flower-float')}>
                    <SmartImage
                      src={slide.image.src}
                      alt={on ? slide.image.alt : ''}
                      fill
                      priority={i === 0}
                      sizes="(max-width: 768px) 92vw, 56vw"
                      className="object-contain [filter:drop-shadow(0_28px_30px_rgba(0,0,0,0.3))]"
                    />
                  </div>
                ) : (
                  /* Foto comum: moldura em arco, para não virar retângulo solto. */
                  <div className="absolute inset-0 flex items-center justify-center py-2">
                    <div
                      className={cn(
                        'relative aspect-[4/5] h-full max-h-full overflow-hidden rounded-t-[999px] rounded-b-3xl shadow-[0_30px_60px_-20px_rgba(0,0,0,0.55)] ring-1 ring-white/25',
                        on && 'flower-float',
                      )}
                    >
                      <SmartImage
                        src={slide.image.src}
                        alt={on ? slide.image.alt : ''}
                        fill
                        priority={i === 0}
                        sizes="(max-width: 768px) 70vw, 36vw"
                        className="object-cover"
                      />
                    </div>
                  </div>
                )}
                {slide.cutout && (
                  <div
                    aria-hidden
                    className="flower-floor pointer-events-none absolute inset-x-[22%] bottom-[1%] h-[4%] rounded-[50%] blur-[10px]"
                    style={{ background: `radial-gradient(closest-side, ${slide.theme.shade}, transparent)` }}
                  />
                )}
              </div>

              {/* Texto */}
              <div className="flower-copy md:order-1">
                <div className={cn('flex flex-col gap-4 md:gap-6', on && 'flower-slide-in')}>
                  <div className="flex items-center gap-3 text-micro uppercase tracking-caps-wide" style={{ color: slide.theme.accent }}>
                    <span aria-hidden className="tabular-nums">
                      {String(i + 1).padStart(2, '0')} / {String(slides.length).padStart(2, '0')}
                    </span>
                    {eyebrow && (
                      <>
                        <span aria-hidden className="h-px w-8 bg-current opacity-60" />
                        <span>{eyebrow}</span>
                      </>
                    )}
                  </div>

                  <h2
                    className="font-heading text-[clamp(2.25rem,6vw,4.75rem)] font-light leading-[1.02] text-balance"
                    style={{ color: slide.theme.ink }}
                  >
                    {slide.name}
                  </h2>

                  {slide.description && (
                    <p className="max-w-md text-sm leading-prose text-pretty md:text-base">{slide.description}</p>
                  )}

                  <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                    <span className="font-heading text-3xl md:text-4xl" style={{ color: slide.theme.ink }}>
                      {slide.priceLabel}
                    </span>
                    {slide.compareLabel && (
                      <span className="text-sm line-through opacity-75" style={{ color: slide.theme.ink }}>
                        {labels.was[i]}
                      </span>
                    )}
                  </div>

                  <div>
                    <LocaleLink
                      href={slide.href}
                      style={{ '--fill': 'var(--vinho)' } as CSSProperties}
                      className="btn-fill group inline-flex min-h-12 items-center gap-3 bg-creme px-8 py-4 text-micro uppercase tracking-caps text-tinta transition-colors duration-500 ease-editorial hover:text-creme"
                    >
                      {labels.cta}
                      <ArrowRight
                        className="size-3.5 transition-transform duration-300 ease-editorial group-hover:translate-x-1"
                        strokeWidth={1.5}
                      />
                    </LocaleLink>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )
      })}

      <PetalField palette={current.theme.petals} className="pointer-events-none absolute inset-0 z-[5] size-full" />

      {many && (
        <div
          className="absolute inset-x-0 bottom-0 z-20 mx-auto flex max-w-7xl items-center justify-between px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:px-9 md:pb-6"
          style={{ color: current.theme.ink }}
        >
          <div className="flex">
            {slides.map((slide, i) => (
              <button
                key={slide.id}
                type="button"
                aria-label={labels.goTo[i]}
                aria-current={i === active ? 'true' : undefined}
                onClick={() => setActive(i)}
                className="group grid h-12 min-w-11 place-items-center px-1"
              >
                <span className="relative block h-0.5 w-7 overflow-hidden bg-current/30 md:w-10">
                  <span
                    key={i === active ? `${active}-${autoplay}` : 'idle'}
                    className={cn(
                      'absolute inset-y-0 left-0 block bg-current',
                      i === active ? (autoplay ? 'flower-progress w-full' : 'w-full') : 'w-0',
                      paused && 'flower-progress-paused',
                    )}
                    style={{ '--slide-ms': `${SLIDE_MS}ms` } as CSSProperties}
                  />
                </span>
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            {[-1, 1].map((d) => (
              <button
                key={d}
                type="button"
                aria-label={d < 0 ? labels.prev : labels.next}
                onClick={() => go(d)}
                className="grid size-12 place-items-center rounded-full border border-current/40 transition-transform active:scale-[0.96]"
              >
                {d < 0 ? <ArrowLeft className="size-4" /> : <ArrowRight className="size-4" />}
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  )
}
