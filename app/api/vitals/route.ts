import { NextResponse } from 'next/server'
import { headers } from 'next/headers'

/**
 * Sink de Core Web Vitals (RUM). O deploy é self-hosted (EC2/Docker), então o
 * Speed Insights da Vercel não coleta — este endpoint recebe as métricas do
 * navegador e as registra como log estruturado de uma linha, tenant-tagueado
 * pelo host, SEM PII. Um coletor externo pode agregar depois; hoje o valor é
 * ter a medição, coerente com o restante da telemetria (contadores locais).
 */

const METRIC_NAMES = new Set(['LCP', 'INP', 'CLS', 'FCP', 'TTFB'])
const RATINGS = new Set(['good', 'needs-improvement', 'poor'])

/** Rota normalizada: sem query/fragmento e sem ids na URL (evita PII/cardinalidade). */
function normalizeRoute(raw: unknown): string {
  if (typeof raw !== 'string' || !raw) return '/'
  const pathname = raw.split(/[?#]/, 1)[0]
  if (!pathname.startsWith('/') || pathname.length > 512) return '/'
  return pathname
}

export async function POST(request: Request): Promise<Response> {
  // Lê como texto primeiro: beacons abortados na navegação chegam com corpo
  // vazio/truncado, e `request.json()` num corpo vazio LANÇA (poluindo o log
  // do servidor mesmo quando capturado). Corpo vazio = descarte silencioso.
  const raw = await request.text().catch(() => '')
  if (!raw.trim()) return new NextResponse(null, { status: 204 })

  let body: Record<string, unknown>
  try {
    body = JSON.parse(raw) as Record<string, unknown>
  } catch {
    return new NextResponse(null, { status: 204 })
  }

  const name = String(body.name ?? '')
  const value = Number(body.value)
  // Métrica desconhecida ou valor inválido é descartada silenciosamente: este
  // endpoint é best-effort e não deve virar vetor de log spam.
  if (!METRIC_NAMES.has(name) || !Number.isFinite(value) || value < 0) {
    return new NextResponse(null, { status: 204 })
  }

  const rating = RATINGS.has(String(body.rating))
    ? String(body.rating)
    : 'unknown'
  const hdrs = await headers()
  const tenantHost = hdrs.get('host') ?? 'unknown'

  if (process.env.NODE_ENV === 'production') {
    console.log(
      JSON.stringify({
        type: 'web-vital',
        metric: name,
        // CLS é adimensional; as demais são em ms. Arredonda para não
        // guardar precisão espúria.
        value: name === 'CLS' ? Math.round(value * 1000) / 1000 : Math.round(value),
        rating,
        route: normalizeRoute(body.route),
        navigationType:
          typeof body.navigationType === 'string'
            ? body.navigationType
            : 'unknown',
        tenantHost,
      }),
    )
  }

  return new NextResponse(null, { status: 204 })
}
