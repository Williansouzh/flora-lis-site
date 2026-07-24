'use client'

import { usePathname } from 'next/navigation'
import { useReportWebVitals } from 'next/web-vitals'

/**
 * Envia Core Web Vitals ao sink próprio (`/api/vitals`). Web Vitals são
 * métricas de desempenho anônimas (LCP/INP/CLS/FCP/TTFB), não dado pessoal —
 * por isso não dependem do consentimento de analytics.
 *
 * Usa `sendBeacon` para sobreviver ao unload da página; o payload só carrega
 * a métrica e a rota (sem query string, sem identificadores).
 */
export function WebVitalsReporter() {
  const pathname = usePathname()

  useReportWebVitals((metric) => {
    const body = JSON.stringify({
      name: metric.name,
      value: metric.value,
      rating: metric.rating,
      navigationType: metric.navigationType,
      route: pathname,
    })

    if (navigator.sendBeacon) {
      navigator.sendBeacon('/api/vitals', body)
      return
    }
    void fetch('/api/vitals', {
      method: 'POST',
      body,
      keepalive: true,
      headers: { 'Content-Type': 'application/json' },
    }).catch(() => {})
  })

  return null
}
