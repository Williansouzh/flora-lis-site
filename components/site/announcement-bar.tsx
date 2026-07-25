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
export function AnnouncementBar({
  text,
  countdownTo,
}: {
  text: string
  /** ISO do fim da campanha — quando presente, mostra a contagem regressiva. */
  countdownTo?: string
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

  return (
    <p className="bg-vinho px-4 py-2 text-center text-sm text-primary-foreground">
      {text}
      {left && <span className="ml-2 font-medium text-dourado-claro">termina em {left}</span>}
    </p>
  )
}
