'use client'

import { useEffect, useState } from 'react'

/**
 * Confete discreto na confirmação do pedido — puramente decorativo, CSS puro
 * (sem canvas, sem lib nova), some sozinho depois de um instante.
 *
 * As cores vêm das CSS vars do tema (--vinho/--dourado/--musgo/--rosa), então
 * o efeito acompanha a paleta de QUALQUER loja sem hex fixo. As posições são
 * derivadas do índice, nunca de `Math.random()`: um valor aleatório no render
 * produziria HTML diferente entre a passagem do servidor e a hidratação no
 * cliente — o mesmo tipo de mismatch que já apareceu neste projeto com ids
 * gerados em tempo de render.
 *
 * `prefers-reduced-motion` já zera a duração de toda animação globalmente
 * (globals.css): as peças aparecem e struggle nada — só somem no fim do timer.
 */
const COLORS = ['var(--vinho)', 'var(--dourado)', 'var(--musgo)', 'var(--rosa)']
const PIECE_COUNT = 14
/** Tempo em tela — cobre a queda mais o atraso escalonado da última peça. */
const VISIBLE_MS = 2200

export function ConfettiBurst() {
  const [visible, setVisible] = useState(true)

  useEffect(() => {
    const id = setTimeout(() => setVisible(false), VISIBLE_MS)
    return () => clearTimeout(id)
  }, [])

  if (!visible) return null

  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-x-0 top-16 z-40 h-0 overflow-visible"
    >
      {Array.from({ length: PIECE_COUNT }, (_, i) => (
        <span
          key={i}
          className="confetti-piece"
          style={{
            left: `${(i / PIECE_COUNT) * 100}%`,
            background: COLORS[i % COLORS.length],
            borderRadius: i % 3 === 0 ? '50%' : '2px',
            animationDelay: `${(i % 5) * 80}ms`,
          }}
        />
      ))}
    </div>
  )
}
