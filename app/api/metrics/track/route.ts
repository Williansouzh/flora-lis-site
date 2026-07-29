import { NextResponse } from 'next/server'
import { apiFetch } from '@/lib/api/client'
import { FUNNEL_EVENTS } from '@/lib/analytics/funnel'

/**
 * BFF do funil: recebe o beacon anônimo da vitrine e repassa para a API, que
 * agrega por loja (o host é encaminhado pelo `apiFetch`). Best-effort — sempre
 * responde 204 e engole erros; uma métrica jamais deve quebrar a navegação.
 * Corpo vazio/beacon truncado é descartado silenciosamente.
 */
export async function POST(request: Request): Promise<Response> {
  const raw = await request.text().catch(() => '')
  if (raw.trim()) {
    try {
      const { event } = JSON.parse(raw) as { event?: unknown }
      if (typeof event === 'string' && (FUNNEL_EVENTS as readonly string[]).includes(event)) {
        await apiFetch('/metrics/funnel/track', {
          method: 'POST',
          body: { event },
        }).catch(() => {})
      }
    } catch {
      // JSON inválido — ignora.
    }
  }
  return new NextResponse(null, { status: 204 })
}
