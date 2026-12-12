'use client'

import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { SmartImage } from '@/components/ui/smart-image'
import { PetalField } from '@/components/ui/petal-field'
import type { FlowerTheme } from '@/lib/flower-theme'
import { prefersReducedMotion } from '@/lib/petal-canvas'
import { cn } from '@/lib/utils'

export interface FlowerSlide {
  src: string
  alt: string
}

/** Intervalo da troca automática de buquê. */
const AUTOPLAY_MS = 7500

/**
 * Palco do hero "em flor": gradiente derivado de UMA cor, raios de luz, grão,
 * vinheta, pétalas e o buquê (um ou vários, em crossfade). O texto entra como
 * `children`, vindo do servidor — o `HeroText` da vitrine continua sendo a
 * única fonte de título, descrição e botões.
 *
 * Mobile primeiro: no celular o buquê vem em cima e o texto embaixo; a partir
 * de `md`, texto à esquerda e buquê à direita.
 *
 * A foto precisa ser um recorte (fundo transparente). Com uma foto comum o
 * buquê aparece como um retângulo flutuando — por isso o admin oferece o botão
 * "Enviar e tirar o fundo" no cadastro do produto.
 */
export function HeroEmFlorStage({
  theme,
  slides,
  children,
}: {
  theme: FlowerTheme
  slides: FlowerSlide[]
  children: ReactNode
}) {
  const [active, setActive] = useState(0)
  const [paused, setPaused] = useState(false)
  const many = slides.length > 1

  useEffect(() => {
    if (!many || paused || prefersReducedMotion()) return
    const id = setInterval(
      () => setActive((i) => (i + 1) % slides.length),
      AUTOPLAY_MS,
    )
    return () => clearInterval(id)
  }, [many, paused, slides.length])

  const go = (delta: number) =>
    setActive((i) => (i + delta + slides.length) % slides.length)

  const bg = `
    radial-gradient(ellipse 60% 70% at 74% 46%, ${theme.glow}55, transparent 72%),
    radial-gradient(ellipse 70% 60% at 8% 0%, ${theme.bg2}, transparent 70%),
    linear-gradient(155deg, ${theme.bg2} 0%, ${theme.bg} 42%, ${theme.bg3} 100%)`

  return (
    <section
      data-flower-mode={theme.mode}
      className="hero-typeset relative isolate overflow-hidden border-b border-border"
      style={
        {
          background: bg,
          // Cores do texto vêm da paleta derivada (contraste conferido nos testes),
          // e não dos cinzas fixos do tema da loja — ver `.flower-copy` no CSS.
          '--flower-ink': theme.ink,
          '--flower-bg': theme.bg2,
        } as CSSProperties
      }
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      aria-roledescription={many ? 'carrossel' : undefined}
    >
      {/* Raios de luz girando devagar atrás do buquê. */}
      <div
        aria-hidden
        className="flower-rays pointer-events-none absolute -right-[10%] top-1/2 -z-10 size-[130vmin] -translate-y-1/2"
        style={{
          background: `repeating-conic-gradient(from 0deg, ${theme.glow}57 0deg 5deg, transparent 5deg 22deg)`,
        }}
      />
      {/* Vinheta: a luz cai nas bordas. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          background: `radial-gradient(ellipse 85% 85% at 62% 46%, transparent 50%, ${theme.shade} 100%)`,
        }}
      />
      {/* Grão de filme: ruído cinza em overlay, sutil. */}
      <div aria-hidden className="flower-grain pointer-events-none absolute inset-0 -z-10" />
      <PetalField palette={theme.petals} className="pointer-events-none absolute inset-0 -z-[5] size-full" />

      <div className="mx-auto grid min-h-[min(46rem,calc(100svh-6rem))] max-w-7xl grid-rows-[clamp(13rem,34svh,22rem)_auto] gap-4 px-6 pb-10 pt-4 md:min-h-[min(44rem,calc(100svh-6rem))] md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] md:grid-rows-1 md:items-center md:gap-10 md:px-12 md:py-16">
        {/* Buquê: no celular fica em cima do texto. */}
        <div className="relative md:order-2 md:h-[min(34rem,70svh)]">
          {slides.map((slide, i) => (
            <div
              key={slide.src}
              aria-hidden={i !== active}
              className={cn(
                'flower-bouquet absolute inset-0 transition-[opacity,transform] duration-700 ease-out motion-reduce:transition-none',
                i === active
                  ? 'flower-float opacity-100'
                  : 'pointer-events-none translate-y-6 scale-90 opacity-0',
              )}
            >
              <SmartImage
                src={slide.src}
                alt={slide.alt}
                fill
                priority={i === 0}
                sizes="(max-width: 768px) 90vw, 50vw"
                className="object-contain [filter:drop-shadow(0_28px_30px_rgba(0,0,0,0.28))]"
              />
            </div>
          ))}
          <div
            aria-hidden
            className="flower-floor pointer-events-none absolute inset-x-[22%] bottom-[2%] h-[5%] rounded-[50%] blur-[10px]"
            style={{
              background: `radial-gradient(closest-side, ${theme.shade}, transparent)`,
            }}
          />
        </div>

        <div className="flower-copy md:order-1">{children}</div>
      </div>

      {many && (
        <div className="absolute inset-x-0 bottom-0 z-10 mx-auto flex max-w-7xl items-center justify-between px-6 pb-3 md:px-12">
          <div className="flex" role="tablist" aria-label="Escolher buquê">
            {slides.map((s, i) => (
              <button
                key={s.src}
                type="button"
                role="tab"
                aria-selected={i === active}
                aria-label={`Buquê ${i + 1} de ${slides.length}`}
                onClick={() => setActive(i)}
                className="grid size-11 place-items-center"
              >
                <span
                  className={cn(
                    'block h-0.5 bg-current transition-[width,opacity] duration-300',
                    i === active ? 'w-9 opacity-100' : 'w-5 opacity-40',
                  )}
                />
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            {[-1, 1].map((d) => (
              <button
                key={d}
                type="button"
                aria-label={d < 0 ? 'Buquê anterior' : 'Próximo buquê'}
                onClick={() => go(d)}
                className="grid size-11 place-items-center rounded-full border border-current/40 transition-transform active:scale-[0.96]"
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
