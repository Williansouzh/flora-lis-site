'use client'

import { useEffect, useState } from 'react'

/**
 * Contagem regressiva até um instante ABSOLUTO.
 *
 * O prazo é calculado no servidor, no fuso da loja, e chega aqui como ISO com
 * offset. O cliente só mede a diferença — assim um visitante em outro fuso vê
 * o mesmo prazo que o lojista prometeu, em vez de "18h" no relógio dele.
 *
 * Renderiza `null` até o primeiro tick para não haver divergência de
 * hidratação: no servidor "faltam 3h12" e no cliente "faltam 3h11" seriam HTML
 * diferentes para a mesma árvore.
 */
export function DailyPickCountdown({ until }: { until: string }) {
  const [left, setLeft] = useState<number | null>(null)

  useEffect(() => {
    const deadline = new Date(until).getTime()
    const tick = () => setLeft(Math.max(0, deadline - Date.now()))
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [until])

  if (left === null) return null
  if (left === 0) {
    return (
      <span className="text-sm text-muted-foreground">
        Prazo encerrado por hoje
      </span>
    )
  }

  const totalSeconds = Math.floor(left / 1000)
  const h = Math.floor(totalSeconds / 3600)
  const m = Math.floor((totalSeconds % 3600) / 60)
  const s = totalSeconds % 60
  const pad = (n: number) => String(n).padStart(2, '0')

  return (
    <span className="flex items-baseline gap-3">
      <span className="text-[0.5625rem] font-medium uppercase tracking-[0.25em] text-pedra">
        Peça em
      </span>
      {/*
        `tabular-nums` trava a largura dos dígitos: sem isso o bloco inteiro
        treme a cada segundo, porque 1 e 8 têm larguras diferentes na serifada.
        `aria-live` fica FORA: um leitor de tela anunciando o relógio a cada
        segundo torna a página inutilizável.
      */}
      <time
        dateTime={until}
        className="font-heading text-2xl tabular-nums text-vinho"
      >
        {pad(h)}:{pad(m)}:{pad(s)}
      </time>
    </span>
  )
}
