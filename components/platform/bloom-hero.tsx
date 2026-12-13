'use client'

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { PetalField } from '@/components/ui/petal-field'
import { SmartImage } from '@/components/ui/smart-image'
import { deriveFlowerTheme } from '@/lib/flower-theme'
import { motionLevelOf, prefersReducedMotion } from '@/lib/petal-canvas'
import { cn } from '@/lib/utils'
import { FlowerAtmosphere, flowerGradient } from '@/components/home/flower-backdrop'

export interface BloomBouquet {
  id: string
  src: string
  alt: string
  /** Nome curto da cor ("Vinho"); aparece no seletor. */
  name: string
  /** Cor-base da paleta: dela saem fundo, luz, texto e pétalas. */
  accent: string
  /** Rótulo do botão para leitor de tela ("Mostrar o tema Vinho"). */
  pick: string
}

/** Tempo de cada buquê na tela, em ms. */
const CYCLE_MS = 6500

/**
 * Hero do site de vendas: o MESMO truque que a Floruna entrega às lojas — o
 * banner veste a cor do buquê — mostrado como demonstração. O visitante vê o
 * gradiente, a luz, o texto e as pétalas trocarem de cor sozinhos e pode
 * escolher uma cor no seletor: "a sua loja pode ser assim" sem uma frase de
 * convencimento.
 *
 * O texto (título, subtítulo, botões) chega pronto do servidor em `children`;
 * ele herda a cor da paleta ativa por `color: inherit` e usa
 * `var(--flower-accent)` no grifo. Cada cor tem a PRÓPRIA camada de fundo e a
 * troca é por opacidade, porque gradiente não anima.
 */
export function BloomHero({
  bouquets,
  groupLabel,
  hint,
  children,
}: {
  bouquets: BloomBouquet[]
  /** Nome do grupo de botões ("Escolha uma cor"). */
  groupLabel: string
  /** Frase curta sob o seletor. */
  hint: string
  children: ReactNode
}) {
  const [active, setActive] = useState(0)
  const [paused, setPaused] = useState(false)
  const [auto, setAuto] = useState(false)
  const rootRef = useRef<HTMLElement>(null)
  const themes = bouquets.map((b) => deriveFlowerTheme(b.accent))
  const theme = themes[active]

  useEffect(() => {
    const el = rootRef.current
    if (!el) return
    setAuto(!prefersReducedMotion() && motionLevelOf(el) === 'full')
  }, [])

  useEffect(() => {
    if (!auto || paused) return
    const id = setTimeout(() => setActive((i) => (i + 1) % bouquets.length), CYCLE_MS)
    return () => clearTimeout(id)
  }, [auto, paused, active, bouquets.length])

  useEffect(() => {
    const onVisibility = () => setPaused(document.hidden)
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [])

  const vars = {
    '--flower-ink': theme.ink,
    '--flower-accent': theme.accent,
    '--flower-bg': theme.bg2,
    color: theme.ink,
  } as CSSProperties

  return (
    <section
      ref={rootRef}
      data-flower-mode={theme.mode}
      className="relative isolate overflow-hidden transition-colors duration-700 motion-reduce:transition-none"
      style={vars}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(document.hidden)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(document.hidden)}
    >
      {bouquets.map((b, i) => (
        <div
          key={b.id}
          aria-hidden
          className={cn(
            '-z-20 absolute inset-0 transition-opacity duration-1000 ease-out motion-reduce:transition-none',
            i === active ? 'opacity-100' : 'opacity-0',
          )}
          style={{ background: flowerGradient(themes[i]) }}
        />
      ))}
      <FlowerAtmosphere theme={theme} petals={false} />
      <PetalField palette={theme.petals} className="pointer-events-none absolute inset-0 -z-[5] size-full" />

      <div className="mx-auto grid max-w-7xl gap-x-12 gap-y-3 px-5 pb-6 pt-3 md:min-h-[min(46rem,calc(100svh-5rem))] md:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] md:grid-rows-[1fr_auto] md:px-12 md:pb-10 md:pt-12">
        {/* Buquê */}
        <div className="relative h-[clamp(9.5rem,23svh,17rem)] md:col-start-2 md:row-start-1 md:h-auto md:min-h-[24rem]">
          {bouquets.map((b, i) => (
            <div
              key={b.id}
              aria-hidden={i !== active}
              className={cn(
                'absolute inset-0 transition-[opacity,scale] duration-1000 ease-out motion-reduce:transition-none',
                i === active ? 'scale-100 opacity-100' : 'scale-95 opacity-0',
              )}
            >
              <div className={cn('absolute inset-0', i === active && 'flower-float')}>
                <SmartImage
                  src={b.src}
                  alt={i === active ? b.alt : ''}
                  fill
                  priority={i === 0}
                  sizes="(max-width: 768px) 90vw, 46vw"
                  className="object-contain [filter:drop-shadow(0_28px_30px_rgba(0,0,0,0.28))]"
                />
              </div>
            </div>
          ))}
          <div
            aria-hidden
            className="flower-floor pointer-events-none absolute inset-x-[24%] bottom-[1%] h-[4%] rounded-[50%] blur-[10px]"
            style={{ background: `radial-gradient(closest-side, ${theme.shade}, transparent)` }}
          />
        </div>

        {/* Texto: herda a cor da paleta ativa. */}
        <div className="md:col-start-1 md:row-span-2 md:row-start-1 md:self-center">{children}</div>

        {/* Seletor de cor */}
        <div className="md:col-start-2 md:row-start-2">
          <div role="group" aria-label={groupLabel} className="flex flex-wrap items-center gap-x-1 md:justify-center">
            {bouquets.map((b, i) => (
              <button
                key={b.id}
                type="button"
                aria-label={b.pick}
                aria-pressed={i === active}
                onClick={() => setActive(i)}
                className={cn(
                  'group flex min-h-11 items-center gap-2 rounded-full px-2.5 text-xs transition-[opacity,transform] active:scale-[0.96] md:px-3',
                  i === active ? 'opacity-100' : 'opacity-60 hover:opacity-100',
                )}
              >
                <span
                  aria-hidden
                  className={cn(
                    'block size-5 rounded-full ring-offset-2 transition-shadow',
                    i === active ? 'ring-2 ring-current' : 'ring-1 ring-current/40',
                  )}
                  style={{ background: themes[i].accent, ['--tw-ring-offset-color' as string]: theme.bg2 }}
                />
                <span className="hidden md:inline">{b.name}</span>
              </button>
            ))}
          </div>
          <p className="mt-1 text-xs opacity-80 md:text-center">{hint}</p>
        </div>
      </div>
    </section>
  )
}
