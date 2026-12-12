'use client'

import { useEffect, useRef } from 'react'
import {
  allFallen,
  createPetals,
  petalBudget,
  speedFactor,
  stepPetal,
} from '@/lib/petals'
import {
  drawPetal,
  motionLevelOf,
  prefersReducedMotion,
} from '@/lib/petal-canvas'

/**
 * Pétalas que caem na confirmação do pedido — puramente decorativas.
 *
 * Substitui o confete: numa floricultura, "pedido recebido" combina mais com
 * pétalas do que com papel picado, e o efeito já conversa com o resto da
 * vitrine. Canvas puro, sem lib nova, e some sozinho.
 *
 * Respeita três travas, nesta ordem:
 *  1. `prefers-reduced-motion` do sistema → não desenha nada.
 *  2. `data-motion` da loja (`off` = tom Sóbrio/funerário) → não desenha nada.
 *  3. Celular → menos pétalas, para poupar bateria.
 *
 * As cores vêm das CSS vars do tema da loja (mesma regra do confete antigo),
 * então a paleta acompanha QUALQUER loja sem hex fixo. O sorteio das posições
 * acontece só dentro do `useEffect`, depois da hidratação — nunca no render —
 * para não gerar HTML diferente entre servidor e cliente.
 */
const PALETTE_VARS = ['--rosa', '--rosa-claro', '--vinho', '--dourado-claro']
/** Paleta de reserva se a loja não definir nenhuma das variáveis. */
const FALLBACK_PALETTE = ['#f4a3b5', '#fbd5de', '#c1274e', '#f1d9a0']
/** Teto de segurança: a animação nunca passa disso, mesmo que algo trave. */
const MAX_MS = 6000
/** Últimos ms em que o canvas some suavemente. */
const FADE_MS = 700

function readPalette(el: HTMLElement): string[] {
  const style = getComputedStyle(el)
  const found = PALETTE_VARS.map((v) => style.getPropertyValue(v).trim()).filter(
    Boolean,
  )
  return found.length > 0 ? found : FALLBACK_PALETTE
}

export function PetalFall() {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    if (prefersReducedMotion()) return

    const level = motionLevelOf(canvas)
    const width = window.innerWidth
    const height = window.innerHeight
    const count = petalBudget(level, width)
    if (count === 0) return

    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    canvas.width = width * dpr
    canvas.height = height * dpr
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

    const palette = readPalette(canvas)
    const petals = createPetals(count, width, height, palette.length)
    const speed = speedFactor(level)

    let raf = 0
    let last = performance.now()
    const start = last
    let elapsed = 0

    const frame = (now: number) => {
      // `dt` limitado: aba em segundo plano volta com um salto enorme.
      const dt = Math.min((now - last) / 1000, 0.05)
      last = now
      elapsed += dt
      const ms = now - start

      ctx.clearRect(0, 0, width, height)
      const fade = Math.min(1, Math.max(0, (MAX_MS - ms) / FADE_MS))
      ctx.globalAlpha = 0.9 * fade
      for (const p of petals) {
        if (stepPetal(p, dt, elapsed, speed)) {
          drawPetal(ctx, p, palette[p.color % palette.length])
        }
      }

      if (ms >= MAX_MS || allFallen(petals, height)) {
        ctx.clearRect(0, 0, width, height)
        return
      }
      raf = requestAnimationFrame(frame)
    }

    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      data-testid="petal-fall"
      className="pointer-events-none fixed inset-0 z-40 size-full"
    />
  )
}
