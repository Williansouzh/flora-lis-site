'use client'

import { useEffect, useRef } from 'react'
import {
  createPetals,
  petalBudget,
  recyclePetal,
  speedFactor,
  stepPetal,
} from '@/lib/petals'
import {
  drawPetal,
  motionLevelOf,
  prefersReducedMotion,
} from '@/lib/petal-canvas'

/**
 * Pétalas caindo em laço dentro de um contêiner (o hero "em flor"). Decorativo.
 *
 * Diferente da queda única da confirmação do pedido: aqui o canvas fica preso
 * ao contêiner (não à janela), roda enquanto estiver visível e usa menos
 * pétalas — ele acompanha o visitante por toda a leitura do banner, então o
 * orçamento de bateria é bem mais apertado.
 *
 * Travas, nesta ordem: `prefers-reduced-motion` → nada; `data-motion="off"` da
 * loja → nada; celular → metade do orçamento; fora da tela ou aba escondida →
 * pausa (o quadro agendado é cancelado, não só ignorado).
 */
const AMBIENT_SHARE = 0.5

export function PetalField({
  palette,
  className,
}: {
  /** Cores das pétalas (hex). */
  palette: readonly string[]
  className?: string
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  // A paleta entra por ref: trocar de cor não pode reiniciar a animação.
  const paletteRef = useRef(palette)
  useEffect(() => {
    paletteRef.current = palette
  }, [palette])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || prefersReducedMotion()) return
    const level = motionLevelOf(canvas)
    const box = canvas.parentElement
    if (!box) return

    let width = box.clientWidth
    let height = box.clientHeight
    const count = Math.ceil(petalBudget(level, width) * AMBIENT_SHARE)
    if (count === 0 || width === 0 || height === 0) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const speed = speedFactor(level)
    const petals = createPetals(count, width, height, 4)
    // Espalha as pétalas pela altura toda no começo: senão o laço nasce com
    // todas empilhadas acima da borda e o banner abre vazio.
    for (const p of petals) p.y = Math.random() * height
    let raf = 0
    let running = false
    let visible = true
    let last = 0
    let elapsed = 0

    const fit = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      width = box.clientWidth
      height = box.clientHeight
      canvas.width = Math.max(1, Math.round(width * dpr))
      canvas.height = Math.max(1, Math.round(height * dpr))
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    fit()

    const frame = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05)
      last = now
      elapsed += dt
      ctx.clearRect(0, 0, width, height)
      ctx.globalAlpha = 0.85
      const colors = paletteRef.current
      for (const p of petals) {
        stepPetal(p, dt, elapsed + 10, speed)
        if (p.y > height + p.size * 2 || p.x > width + 40) {
          recyclePetal(p, width, height)
        }
        drawPetal(ctx, p, colors[p.color % colors.length])
      }
      raf = requestAnimationFrame(frame)
    }

    const sync = () => {
      const shouldRun = visible && !document.hidden
      if (shouldRun && !running) {
        running = true
        last = performance.now()
        raf = requestAnimationFrame(frame)
      } else if (!shouldRun && running) {
        running = false
        cancelAnimationFrame(raf)
      }
    }

    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      sync()
    })
    io.observe(box)
    const ro = new ResizeObserver(fit)
    ro.observe(box)
    document.addEventListener('visibilitychange', sync)
    sync()

    return () => {
      running = false
      cancelAnimationFrame(raf)
      io.disconnect()
      ro.disconnect()
      document.removeEventListener('visibilitychange', sync)
    }
  }, [])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      data-testid="petal-field"
      className={className ?? 'pointer-events-none absolute inset-0 size-full'}
    />
  )
}
