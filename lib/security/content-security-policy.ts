import type { NextRequest, NextResponse } from 'next/server'

export type CspMode = 'off' | 'report-only' | 'enforce'

export function configuredCspMode(): CspMode {
  const configured = process.env.CSP_MODE?.trim().toLowerCase()
  if (configured === 'off' || configured === 'enforce') return configured
  if (configured === 'report-only') return configured
  return process.env.NODE_ENV === 'production' ? 'report-only' : 'off'
}

export function createCspNonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary)
}

export function buildContentSecurityPolicy(nonce: string): string {
  const connectSources = new Set([
    "'self'",
    'https://vitals.vercel-insights.com',
  ])
  addHttpsOrigin(connectSources, process.env.NEXT_PUBLIC_SENTRY_DSN)
  if (process.env.NODE_ENV !== 'production') {
    connectSources.add('ws:')
    connectSources.add('wss:')
  }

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
    "media-src 'self' blob:",
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-src 'none'",
    "frame-ancestors 'none'",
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
): NextResponse {
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin')
  response.headers.set('X-Content-Type-Options', 'nosniff')
  response.headers.set('X-Frame-Options', 'DENY')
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
