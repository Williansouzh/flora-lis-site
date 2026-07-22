'use client'

import { useEffect, useRef, type ReactNode } from 'react'

/**
 * Faz o elemento "puxar" na direção do cursor quando ele se aproxima.
 *
 * Escopo estreito de propósito: usar só na chamada PRINCIPAL de uma seção. Num
 * grid de botões o efeito vira ruído e atrapalha a mira — o elemento foge de
 * onde a pessoa mirou.
 *
 * Condições para ativar:
 *  - `pointer: fine` (mouse de verdade; em toque não existe aproximação);
 *  - `prefers-reduced-motion: no-preference`.
 *
 * O listener fica em `window` e não no elemento: o efeito precisa começar ANTES
 * de o cursor entrar nele, então `mouseenter` não serviria.
 */
interface MagneticProps {
  children: ReactNode
  /** Distância (px) a partir da qual o elemento começa a reagir. */
  radius?: number
  /** Fração do deslocamento do cursor aplicada ao elemento. */
  strength?: number
  className?: string
}

export function Magnetic({
  children,
  radius = 90,
  strength = 0.2,
  className,
}: MagneticProps) {
  const ref = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return

    const fine = window.matchMedia('(pointer: fine)')
    const still = window.matchMedia('(prefers-reduced-motion: reduce)')
    if (!fine.matches || still.matches) return

    let frame = 0
    let currentX = 0
    let currentY = 0
    let targetX = 0
    let targetY = 0

    // Interpolação: o elemento persegue o alvo em vez de saltar até ele — é o
    // que dá a sensação elástica em vez de mecânica.
    const tick = () => {
      currentX += (targetX - currentX) * 0.15
      currentY += (targetY - currentY) * 0.15
      el.style.transform = `translate(${currentX.toFixed(2)}px, ${currentY.toFixed(2)}px)`

      // Para o loop quando já chegou: nada de rAF eterno em segundo plano.
      if (Math.abs(targetX - currentX) > 0.1 || Math.abs(targetY - currentY) > 0.1) {
        frame = requestAnimationFrame(tick)
      } else {
        frame = 0
      }
    }

    const onMove = (e: MouseEvent) => {
      const rect = el.getBoundingClientRect()
      const dx = e.clientX - (rect.left + rect.width / 2)
      const dy = e.clientY - (rect.top + rect.height / 2)
      const inRange = Math.hypot(dx, dy) < radius + rect.width / 2

      targetX = inRange ? dx * strength : 0
      targetY = inRange ? dy * strength : 0
      if (!frame) frame = requestAnimationFrame(tick)
    }

    window.addEventListener('mousemove', onMove, { passive: true })
    return () => {
      window.removeEventListener('mousemove', onMove)
      if (frame) cancelAnimationFrame(frame)
      el.style.transform = ''
    }
  }, [radius, strength])

  return (
    <span ref={ref} className={className} style={{ display: 'inline-block' }}>
      {children}
    </span>
  )
}
