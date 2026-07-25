import 'server-only'
import type { paths as ApiV1Paths } from '@/types/generated/api-v1'
import { cookies, headers } from 'next/headers'
import { SESSION_COOKIE } from '@/lib/services/session'
import { CUSTOMER_COOKIE } from '@/lib/services/customer-session'

/**
 * Cliente HTTP da API NestJS. Roda SEMPRE no servidor (server-only): Server
 * Components, Route Handlers (BFF) e Server Actions. O token de admin/cliente
 * vive em cookie httpOnly e é encaminhado como Bearer aqui no servidor — o
 * browser nunca toca no token.
 */
const API_URL = process.env.API_URL ?? 'http://localhost:4000/api/v1'

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly issues?: unknown,
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

interface ApiEnvelope<T> {
  data: T
  meta: {
    requestId?: string
    timestamp: string
    version: string
  }
}

type Query = Record<string, string | number | boolean | undefined>

type StripApiV1Prefix<Path> = Path extends `/api/v1${infer Relative}`
  ? Relative
  : never

type ExpandOpenApiParameters<Path extends string> =
  Path extends `${infer Prefix}{${string}}${infer Suffix}`
    ? `${Prefix}${string}${ExpandOpenApiParameters<Suffix>}`
    : Path

export type ApiV1Path = ExpandOpenApiParameters<
  StripApiV1Prefix<keyof ApiV1Paths>
>
export type ApiV1RequestPath = ApiV1Path | `${ApiV1Path}?${string}`

interface ApiFetchOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  body?: unknown
  query?: Query
  /** 'admin' → encaminha o cookie de admin; 'customer' → o de cliente. */
  auth?: 'admin' | 'customer'
  /** Token explícito (sobrepõe `auth`). */
  token?: string
  /**
   * Host do tenant passado EXPLICITAMENTE (em vez de ler `headers()`). Usado
   * pelas leituras públicas cacheadas: dentro de `unstable_cache` não se pode
   * ler `headers()`, então o chamador resolve o host uma vez e passa aqui.
   *
   * O `fetch` continua `no-store` — o cache por tenant é do `unstable_cache`
   * (com o host na chave). NUNCA cachear no nível do fetch: a chave do Next não
   * inclui este header e serviria dados de uma loja para outra.
   */
  host?: string
}

async function resolveToken(opts: ApiFetchOptions): Promise<string | undefined> {
  if (opts.token) return opts.token
  if (!opts.auth) return undefined
  const store = await cookies()
  const name = opts.auth === 'admin' ? SESSION_COOKIE : CUSTOMER_COOKIE
  return store.get(name)?.value
}

/**
 * Host que o visitante usou (subdomínio da loja ou domínio próprio) — a API
 * resolve o tenant por ele. Fora de request (build/prerender) retorna
 * undefined e a API cai no tenant padrão.
 */
async function resolveForwardedRequest(): Promise<{
  tenantHost?: string
  forwardedFor?: string
}> {
  try {
    const hdrs = await headers()
    return {
      tenantHost:
        hdrs.get('x-forwarded-host') ?? hdrs.get('host') ?? undefined,
      // O nginx de borda sobrescreve este valor com o peer real antes de a
      // request chegar ao Next. A API só o aceita porque o BFF está na
      // allowlist de proxies confiáveis.
      forwardedFor: hdrs.get('x-forwarded-for') ?? undefined,
    }
  } catch {
    return {}
  }
}

function buildUrl(path: ApiV1RequestPath, query?: Query): string {
  const url = new URL(`${API_URL}${path}`)
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== '') {
        url.searchParams.set(key, String(value))
      }
    }
  }
  return url.toString()
}

export async function apiFetch<T>(
  path: ApiV1RequestPath,
  opts: ApiFetchOptions = {},
): Promise<T> {
  // Com host explícito NÃO lemos `headers()` — permite rodar dentro de
  // `unstable_cache` (leitura pública cacheada, sem dados de request).
  const [token, forwardedRequest] = await Promise.all([
    resolveToken(opts),
    opts.host !== undefined
      ? Promise.resolve({ tenantHost: opts.host, forwardedFor: undefined })
      : resolveForwardedRequest(),
  ])
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (token) headers.Authorization = `Bearer ${token}`
  if (forwardedRequest.tenantHost) {
    headers['x-tenant-host'] = forwardedRequest.tenantHost
  }
  if (forwardedRequest.forwardedFor) {
    headers['x-forwarded-for'] = forwardedRequest.forwardedFor
  }

  const res = await fetch(buildUrl(path, opts.query), {
    method: opts.method ?? 'GET',
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    cache: 'no-store',
    signal: AbortSignal.timeout(8000),
  })

  const payload = await res.json().catch(() => null)

  if (!res.ok) {
    const structuredError =
      payload?.error && typeof payload.error === 'object'
        ? payload.error
        : undefined
    const message =
      structuredError?.message ??
      (typeof payload?.error === 'string' ? payload.error : payload?.message) ??
      'Erro ao comunicar com a API.'
    throw new ApiError(
      res.status,
      message,
      structuredError?.issues ?? payload?.issues,
    )
  }

  if (
    payload &&
    typeof payload === 'object' &&
    'meta' in payload &&
    'data' in payload
  ) {
    return (payload as ApiEnvelope<T>).data
  }
  // Compatibilidade temporária para um API_URL ainda apontando ao legado.
  return payload as T
}
