import type { MotionLevel } from '@/types/brand-tone'
import type { Petal } from '@/lib/petals'

/**
 * Peças de canvas compartilhadas entre a queda única da confirmação do pedido
 * (`PetalFall`) e as pétalas contínuas do hero (`PetalField`). A física fica em
 * `lib/petals.ts`; aqui só o que toca o DOM.
 */

/** Nível de animação da loja: lido do `data-motion` do contêiner da vitrine. */
export function motionLevelOf(el: HTMLElement): MotionLevel {
  const raw = el.closest('[data-motion]')?.getAttribute('data-motion')
  return raw === 'off' || raw === 'subtle' ? raw : 'full'
}

export function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export function drawPetal(
  ctx: CanvasRenderingContext2D,
  p: Petal,
  color: string,
): void {
  const s = p.size
  // Achata no eixo Y para fingir o giro em 3D.
  const squash = Math.abs(Math.cos(p.flip)) * 0.7 + 0.3
  ctx.save()
  ctx.translate(p.x, p.y)
  ctx.rotate(p.rot)
  ctx.scale(1, squash)
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.moveTo(0, -s)
  ctx.bezierCurveTo(s * 0.9, -s * 0.7, s * 0.8, s * 0.6, 0, s)
  ctx.bezierCurveTo(-s * 0.8, s * 0.6, -s * 0.9, -s * 0.7, 0, -s)
  ctx.fill()
  ctx.restore()
}
