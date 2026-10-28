'use client'

import { useEffect } from 'react'

export interface RealtimeEvent {
  id: string
  type: string
  tenantId: string
  aggregateId: string
  occurredAt: string
  payload: Record<string, unknown>
}

export function realtimeBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_API_WS_URL
  if (configured) return configured
  // Chamado também no render (SSR): no servidor não há socket a abrir, e o
  // efeito que conecta só roda no navegador, já com o valor certo.
  if (typeof window === 'undefined') return ''
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
  const host = window.location.hostname
  // O front roda em 3000 e a API em 4000 no compose local. Em produção, o
  // proxy deve encaminhar /api/v1/realtime para a API no mesmo host.
  const apiHost = host === 'localhost' || host === '127.0.0.1' ? `${host}:4000` : window.location.host
  return `${protocol}//${apiHost}/api/v1/realtime`
}

/** Assina eventos de invalidação e reconecta sem interferir no fluxo HTTP. */
export function useRealtime(onEvent: (event: RealtimeEvent) => void, endpoint?: string): void {
  useEffect(() => {
    let socket: WebSocket | null = null
    let retry: number | undefined
    let stopped = false
    let delay = 1_000

    const connect = () => {
      if (stopped) return
      try { socket = new WebSocket(endpoint ?? realtimeBaseUrl()) } catch { schedule(); return }
      socket.onopen = () => { delay = 1_000 }
      socket.onmessage = (message) => {
        try {
          const data = JSON.parse(String(message.data)) as { event?: RealtimeEvent }
          if (data.event?.id && data.event.type) onEvent(data.event)
        } catch { /* mensagens inválidas não podem quebrar a tela */ }
      }
      socket.onclose = () => { socket = null; schedule() }
      socket.onerror = () => socket?.close()
    }
    const schedule = () => {
      if (stopped || retry !== undefined) return
      retry = window.setTimeout(() => { retry = undefined; delay = Math.min(delay * 2, 30_000); connect() }, delay)
    }
    connect()
    return () => {
      stopped = true
      if (retry !== undefined) window.clearTimeout(retry)
      socket?.close()
    }
  }, [endpoint, onEvent])
}
