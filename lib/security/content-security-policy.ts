import type { NextRequest, NextResponse } from 'next/server'

export type CspMode = 'off' | 'report-only' | 'enforce'

export function configuredCspMode(): CspMode {
  const configured = process.env.CSP_MODE?.trim().toLowerCase()
  if (configured === 'off' || configured === 'enforce') return configured
  if (configured === 'report-only') return configured
  return process.env.NODE_ENV === 'production' ? 'enforce' : 'off'
}

export function createCspNonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary)
}

/**
 * Opções de enquadramento. `allowSelfFraming` libera a página a embutir e ser
 * embutida por documentos da MESMA origem — e só isso.
 *
 * Existe por causa da prévia da tela Aparência, que roda a vitrine num
 * <iframe> para isolar o CSS da loja do CSS do painel. Não enfraquece a defesa
 * contra clickjacking: o ataque exige que uma página do ATACANTE embuta a
 * nossa, e cross-origin continua bloqueado. A liberação é aplicada apenas nas
 * rotas /admin, que já estão atrás de autenticação; a vitrine pública
 * permanece em 'none'/DENY.
 */
export interface FramingOptions {
  allowSelfFraming?: boolean
}

export function buildContentSecurityPolicy(
  nonce: string,
  { allowSelfFraming = false }: FramingOptions = {},
): string {
  const connectSources = new Set([
    "'self'",
    'https://vitals.vercel-insights.com',
  ])
  addHttpsOrigin(connectSources, process.env.NEXT_PUBLIC_SENTRY_DSN)
  if (process.env.NODE_ENV !== 'production') {
    connectSources.add('ws:')
    connectSources.add('wss:')
  }

  // O vídeo do produto vem do CDN dos uploads (a rota /uploads redireciona para
  // lá, e a CSP vale também para o destino do redirecionamento). Imagens já
  // passam por `https:`; sem isto o <video> ficaria bloqueado em produção.
  const mediaSources = new Set(["'self'", 'blob:'])
  addHttpsOrigin(mediaSources, process.env.S3_BASE_URL)

  const scriptSources = [
    "'self'",
    `'nonce-${nonce}'`,
    "'strict-dynamic'",
  ]
  if (process.env.NODE_ENV !== 'production') scriptSources.push("'unsafe-eval'")

  const directives = [
    "default-src 'self'",
    `script-src ${scriptSources.join(' ')}`,
    `style-src 'self' 'nonce-${nonce}'`,
    "style-src-attr 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data:",
    `connect-src ${[...connectSources].join(' ')}`,
    `media-src ${[...mediaSources].join(' ')}`,
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    `frame-src ${allowSelfFraming ? "'self'" : "'none'"}`,
    `frame-ancestors ${allowSelfFraming ? "'self'" : "'none'"}`,
  ]
  if (process.env.NODE_ENV === 'production') {
    directives.push('upgrade-insecure-requests')
  }
  directives.push(
    'report-uri /api/security/csp-report',
    'report-to csp-endpoint',
  )
  return directives.join('; ')
}

export function applySecurityResponseHeaders(
  response: NextResponse,
  request: NextRequest,
  policy: string,
  mode: CspMode,
  { allowSelfFraming = false }: FramingOptions = {},
): NextResponse {
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin')
  response.headers.set('X-Content-Type-Options', 'nosniff')
  /*
   * X-Frame-Options precisa acompanhar o `frame-ancestors`: ele é aplicado
   * mesmo com a CSP em `off` (o padrão em desenvolvimento), e `DENY` sozinho já
   * bloqueia o <iframe> da prévia. `SAMEORIGIN` mantém o bloqueio do que
   * importa — enquadramento por outra origem.
   */
  response.headers.set(
    'X-Frame-Options',
    allowSelfFraming ? 'SAMEORIGIN' : 'DENY',
  )
  response.headers.set('X-XSS-Protection', '0')
  response.headers.set('X-Permitted-Cross-Domain-Policies', 'none')
  response.headers.set('X-DNS-Prefetch-Control', 'off')
  response.headers.set('Cross-Origin-Opener-Policy', 'same-origin-allow-popups')
  response.headers.set('Cross-Origin-Resource-Policy', 'same-origin')
  response.headers.set('Origin-Agent-Cluster', '?1')
  response.headers.set(
    'Permissions-Policy',
    [
      'accelerometer=()',
      'browsing-topics=()',
      'camera=()',
      'display-capture=()',
      'geolocation=()',
      'gyroscope=()',
      'magnetometer=()',
      'microphone=()',
      'payment=()',
      'publickey-credentials-get=()',
      'usb=()',
    ].join(', '),
  )

  if (mode !== 'off') {
    const header =
      mode === 'enforce'
        ? 'Content-Security-Policy'
        : 'Content-Security-Policy-Report-Only'
    response.headers.set(header, policy)
    response.headers.set(
      'Reporting-Endpoints',
      `csp-endpoint="${reportingEndpoint(request)}"`,
    )
  }
  return response
}

function reportingEndpoint(request: NextRequest): string {
  const endpoint = request.nextUrl.clone()
  endpoint.pathname = '/api/security/csp-report'
  endpoint.search = ''
  endpoint.hash = ''
  const forwardedProtocol = request.headers
    .get('x-forwarded-proto')
    ?.split(',')[0]
    ?.trim()
  if (forwardedProtocol === 'https') endpoint.protocol = 'https:'
  return endpoint.toString()
}

function addHttpsOrigin(target: Set<string>, rawUrl: string | undefined): void {
  if (!rawUrl) return
  try {
    const url = new URL(rawUrl)
    if (url.protocol === 'https:') target.add(url.origin)
  } catch {
    // DSN inválido já é ignorado pela inicialização do SDK.
  }
}
