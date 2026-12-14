'use client'

import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import Image from 'next/image'
import { FlowerAtmosphere, flowerGradient } from '@/components/home/flower-backdrop'
import { deriveFlowerTheme } from '@/lib/flower-theme'
import { motionLevelOf, prefersReducedMotion } from '@/lib/petal-canvas'
import { cn } from '@/lib/utils'

export interface PhoneStep {
  id: string
  title: string
  body: string
  /** Print real da tela (largura 780 px). */
  screen: { src: string; alt: string; width: number; height: number }
  /** Cor da cena enquanto este passo está ativo. */
  accent: string
}

/** Proporção de um celular de 390 x 844, menos a faixa da "ilha" no topo. */
const NOTCH_INSET = 0.045
const FRAME_RATIO = (844 / 390) * (1 - NOTCH_INSET)

/**
 * Cena de rolagem do site de vendas: o celular fica fixo na tela e, conforme a
 * página rola, a tela dele passa por três momentos reais da Floruna (cadastro,
 * vitrine, pedido) enquanto o texto do passo muda e a cena veste a cor do
 * passo. São prints de verdade, não telas desenhadas.
 *
 * Sem JS, com `prefers-reduced-motion` ou com a animação da loja desligada, a
 * seção é uma lista comum: os três passos aparecem juntos e o celular mostra o
 * primeiro. A versão fixa só liga depois de montar.
 */
export function ScrollPhone({
  steps,
  eyebrow,
  heading,
}: {
  steps: PhoneStep[]
  eyebrow: string
  heading: string
}) {
  const rootRef = useRef<HTMLElement>(null)
  const [pinned, setPinned] = useState(false)
  const [active, setActive] = useState(0)
  const themes = useMemo(() => steps.map((s) => deriveFlowerTheme(s.accent)), [steps])
  const theme = themes[active]

  useEffect(() => {
    const el = rootRef.current
    if (!el) return
    if (prefersReducedMotion() || motionLevelOf(el) !== 'full') return
    setPinned(true)
  }, [])

  useEffect(() => {
    const el = rootRef.current
    if (!el || !pinned) return
    let frame = 0
    const n = steps.length
    const update = () => {
      frame = 0
      const rect = el.getBoundingClientRect()
      const span = rect.height - window.innerHeight
      const p = span > 0 ? Math.min(1, Math.max(0, -rect.top / span)) : 0
      const scaled = Math.min(n - 0.0001, p * n)
      const index = Math.floor(scaled)
      el.style.setProperty('--p', p.toFixed(4))
      el.style.setProperty('--local', (scaled - index).toFixed(4))
      setActive((cur) => (cur === index ? cur : index))
    }
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update)
    }
    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
      if (frame) cancelAnimationFrame(frame)
    }
  }, [pinned, steps.length])

  const vars = { '--p': 0, '--local': 0, color: pinned ? theme.ink : undefined } as CSSProperties

  return (
    <section
      ref={rootRef}
      aria-label={heading}
      data-flower-mode={pinned ? theme.mode : undefined}
      className={cn('relative isolate overflow-x-clip transition-colors duration-700', !pinned && 'bg-vinho text-primary-foreground')}
      style={{ ...vars, height: pinned ? `${steps.length * 75 + 65}svh` : undefined }}
    >
      {pinned &&
        steps.map((s, i) => (
          <div
            key={s.id}
            aria-hidden
            className={cn(
              '-z-20 absolute inset-0 transition-opacity duration-1000 ease-out',
              i === active ? 'opacity-100' : 'opacity-0',
            )}
            style={{ background: flowerGradient(themes[i]) }}
          />
        ))}
      {pinned && <FlowerAtmosphere theme={theme} petals={false} glowSide="center" />}

      <div
        className={cn(
          'mx-auto w-full max-w-7xl px-5 md:px-12',
          pinned
            ? 'sticky top-0 grid h-svh grid-rows-[auto_minmax(0,1fr)] gap-3 pb-4 pt-[5rem] md:grid-cols-[minmax(0,1fr)_auto] md:grid-rows-1 md:items-center md:gap-16 md:pb-10 md:pt-[6.5rem]'
            : 'grid gap-10 py-14 md:grid-cols-[minmax(0,1fr)_auto] md:items-center md:gap-16 md:py-[5.3rem]',
        )}
      >
        <div>
          <p className="text-micro font-bold uppercase tracking-caps opacity-80">{eyebrow}</p>
          <h2 className="mt-[1.125rem] max-w-xl font-heading text-[clamp(1.5rem,3.1vw,2.75rem)] text-inherit max-md:mt-1.5">
            {heading}
          </h2>

          {pinned && (
            <div className="mt-3 flex items-center gap-1.5 md:hidden" aria-hidden>
              {steps.map((s, i) => (
                <span
                  key={s.id}
                  className={cn(
                    'h-1 flex-1 rounded-full transition-opacity duration-300',
                    i === active ? 'bg-current opacity-100' : 'bg-current opacity-25',
                  )}
                />
              ))}
            </div>
          )}

          <ol className="mt-3 grid gap-1 md:mt-10">
            {steps.map((s, i) => {
              const on = !pinned || i === active
              return (
                <li
                  key={s.id}
                  aria-current={pinned && i === active ? 'step' : undefined}
                  className={cn(
                    'grid grid-cols-[2.5rem_1fr] gap-x-3 border-t border-current/25 py-3 transition-opacity duration-500 md:py-5',
                    pinned && !on && 'opacity-60 max-md:hidden',
                  )}
                >
                  <span aria-hidden className="pt-1 font-heading text-xl md:text-3xl" style={{ color: pinned ? theme.accent : undefined }}>
                    {String(i + 1).padStart(2, '0')}
                  </span>
                  <div>
                    <h3 className="font-heading text-2xl md:text-[1.9rem]">{s.title}</h3>
                    <p
                      className={cn(
                        'mt-2 max-w-[28rem] text-[0.9375rem] transition-[opacity,max-height] duration-500 md:text-base',
                        pinned && !on ? 'max-h-0 overflow-hidden opacity-0' : 'max-h-40 opacity-90',
                      )}
                    >
                      {s.body}
                    </p>
                  </div>
                </li>
              )
            })}
          </ol>
        </div>

        {/* Celular */}
        <div
          className={cn(
            'relative mx-auto min-h-0 justify-self-center',
            pinned
              ? 'h-full max-h-[52svh] max-w-[72vw] md:h-[min(100%,46rem)] md:max-h-[min(76svh,46rem)] md:max-w-none'
              : 'w-[min(17rem,70vw)]',
          )}
          style={pinned ? { aspectRatio: '390 / 844' } : undefined}
        >
          <div
            className="relative size-full rounded-[2.4rem] bg-neutral-900 p-[0.55rem] shadow-[0_40px_80px_-24px_rgb(0_0_0/0.55)] md:rounded-[3rem] md:p-[0.7rem]"
            style={pinned ? { transform: 'rotate(calc((var(--p) - 0.5) * -5deg))' } : undefined}
          >
            <div className="relative size-full overflow-hidden rounded-[1.9rem] bg-background md:rounded-[2.4rem]">
              <div className="absolute inset-x-0 bottom-0 overflow-hidden" style={{ top: `${NOTCH_INSET * 100}%` }}>
              {steps.map((s, i) => {
                const ratio = s.screen.height / s.screen.width
                const travel = Math.max(0, (1 - FRAME_RATIO / ratio) * 100)
                const show = !pinned ? i === 0 : i === active
                return (
                  <div
                    key={s.id}
                    aria-hidden={!show}
                    className={cn(
                      'absolute inset-0 transition-opacity duration-500',
                      show ? 'opacity-100' : 'opacity-0',
                    )}
                  >
                    <div
                      className="w-full will-change-transform"
                      style={
                        pinned
                          ? { transform: `translateY(calc(var(--local) * -${travel.toFixed(2)}%))` }
                          : undefined
                      }
                    >
                      <Image
                        src={s.screen.src}
                        alt={show ? s.screen.alt : ''}
                        width={s.screen.width}
                        height={s.screen.height}
                        sizes="(max-width: 768px) 70vw, 22rem"
                        className="block h-auto w-full"
                        priority={false}
                      />
                    </div>
                  </div>
                )
              })}
              </div>
              <span
                aria-hidden
                className="absolute left-1/2 top-[1.5%] h-[2.4%] w-[27%] -translate-x-1/2 rounded-full bg-neutral-900"
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
