'use client'

import { useEffect, useRef } from 'react'
import { trackFunnel, type FunnelEvent } from '@/lib/analytics/funnel'

/**
 * Dispara UMA vez, ao montar, um evento de funil (ver produto / iniciar
 * checkout). Componente minúsculo para páginas de servidor instrumentarem o
 * funil sem virarem client. O `key` (ex.: slug do produto) reinicia o disparo
 * quando o conteúdo muda dentro da mesma rota.
 */
export function FunnelTracker({ event }: { event: FunnelEvent }) {
  const fired = useRef(false)
  useEffect(() => {
    if (fired.current) return
    fired.current = true
    trackFunnel(event)
  }, [event])
  return null
}
