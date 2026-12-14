'use client'

import { useEffect, useRef } from 'react'
import { motionLevelOf, prefersReducedMotion } from '@/lib/petal-canvas'
import { cn } from '@/lib/utils'

/**
 * Faixa de tipografia gigante que corre com a rolagem: a primeira linha anda
 * para um lado e a segunda para o outro, enquanto a seção cruza a tela. Não há
 * relógio, só a posição da página: parar de rolar para a faixa.
 *
 * Sem JS, com `prefers-reduced-motion` ou com a animação da loja desligada, as
 * linhas ficam paradas e cortadas na borda.
 */
export function ScrollMarquee({ lines, label }: { lines: string[][]; label: string }) {
  const rootRef = useRef<HTMLElement>(null)
  const rowA = useRef<HTMLDivElement>(null)
  const rowB = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = rootRef.current
    if (!el || prefersReducedMotion() || motionLevelOf(el) !== 'full') return
    let frame = 0
    const update = () => {
      frame = 0
      const rect = el.getBoundingClientRect()
      const vh = window.innerHeight
      // 0 quando a faixa entra por baixo, 1 quando sai por cima.
      const p = Math.min(1, Math.max(0, (vh - rect.top) / (vh + rect.height)))
      const shift = (p - 0.5) * 1.6 // em larguras de tela
      if (rowA.current) rowA.current.style.transform = `translate3d(${(-shift * 38).toFixed(2)}vw,0,0)`
      if (rowB.current) rowB.current.style.transform = `translate3d(${(shift * 38).toFixed(2)}vw,0,0)`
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
  }, [])

  return (
    <section
      ref={rootRef}
      aria-label={label}
      className="overflow-hidden border-y border-border py-8 md:py-14"
    >
      {lines.map((words, row) => (
        <div
          key={row}
          ref={row === 0 ? rowA : row === 1 ? rowB : undefined}
          aria-hidden={row > 0}
          style={{ fontVariationSettings: "'opsz' 48, 'SOFT' 60, 'WONK' 0", fontWeight: 450 }}
          className={cn(
            'flex w-max items-baseline gap-[0.5em] whitespace-nowrap font-heading text-[clamp(3rem,10.5vw,9.5rem)] leading-[1.02] will-change-transform',
            row === 0 ? 'ml-[-6vw]' : 'ml-[-30vw] italic text-vinho',
          )}
        >
          {[...words, ...words].map((w, i) => (
            <span key={`${w}-${i}`} className="flex items-baseline gap-[0.5em]">
              {w}
              <span aria-hidden className="inline-block size-[0.14em] translate-y-[-0.28em] rounded-full bg-current opacity-60" />
            </span>
          ))}
        </div>
      ))}
    </section>
  )
}
