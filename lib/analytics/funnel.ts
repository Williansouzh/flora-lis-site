export const FUNNEL_EVENTS = [
  'view_product',
  'add_to_cart',
  'begin_checkout',
] as const
export type FunnelEvent = (typeof FUNNEL_EVENTS)[number]

/**
 * Dispara um evento de funil para o sink próprio (`/api/metrics/track`), que
 * agrega por loja/dia na API. Anônimo e agregado (sem PII, sem id de sessão) —
 * como os Web Vitals, não depende do consentimento de analytics. Best-effort:
 * usa `sendBeacon` para sobreviver ao unload e engole qualquer falha (métrica
 * nunca deve atrapalhar a navegação).
 */
export function trackFunnel(event: FunnelEvent): void {
  if (typeof navigator === 'undefined') return
  const body = JSON.stringify({ event })
  try {
    if (navigator.sendBeacon) {
      navigator.sendBeacon(
        '/api/metrics/track',
        new Blob([body], { type: 'application/json' }),
      )
      return
    }
    void fetch('/api/metrics/track', {
      method: 'POST',
      body,
      keepalive: true,
      headers: { 'Content-Type': 'application/json' },
    }).catch(() => {})
  } catch {
    // Silencioso de propósito.
  }
}
