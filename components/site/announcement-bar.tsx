'use client'

import { useEffect, useState } from 'react'

/** "2d 4h 12m" restantes até `target` (ou vazio quando já passou). */
function remaining(target: number): string {
  const diff = target - Date.now()
  if (diff <= 0) return ''
  const d = Math.floor(diff / 86_400_000)
  const h = Math.floor((diff % 86_400_000) / 3_600_000)
  const m = Math.floor((diff % 3_600_000) / 60_000)
  return [d ? `${d}d` : '', `${h}h`, `${m}m`].filter(Boolean).join(' ')
}

/**
 * Faixa de anúncio no topo do site. Reaproveitada pela loja (texto do tema) e
 * pela campanha ativa (texto + contagem regressiva opcional até o término).
 */
const HEX = /^#[0-9a-fA-F]{6}$/

export function AnnouncementBar({
  text,
  countdownTo,
  bg,
}: {
  text: string
  /** ISO do fim da campanha — quando presente, mostra a contagem regressiva. */
  countdownTo?: string
  /** Cor de fundo da faixa (hex). Vazio = cor principal do tema. */
  bg?: string
}) {
  const target = countdownTo ? new Date(countdownTo).getTime() : NaN
  const [left, setLeft] = useState('')

  useEffect(() => {
    if (Number.isNaN(target)) return
    const tick = () => setLeft(remaining(target))
    tick()
    const id = setInterval(tick, 60_000)
    return () => clearInterval(id)
  }, [target])

  if (!text.trim()) return null

  const style = bg && HEX.test(bg) ? { backgroundColor: bg } : undefined

  return (
    <p
      data-announcement-bar
      className="bg-vinho px-4 py-2 text-center text-sm text-primary-foreground"
      style={style}
    >
      {text}
      {left && <span className="ml-2 font-medium text-dourado-claro">termina em {left}</span>}
    </p>
  )
}
