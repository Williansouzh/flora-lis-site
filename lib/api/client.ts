import 'server-only'
import type {
  components as ApiV1Components,
  paths as ApiV1Paths,
} from '@/types/generated/api-v1'
import { cookies, headers } from 'next/headers'
import { SESSION_COOKIE } from '@/lib/services/session'
import { CUSTOMER_COOKIE } from '@/lib/services/customer-session'
import { resolveApiBase, routingFromEnv } from './routing'

/**
 * Cliente HTTP da API (NestJS ou, para lojas já migradas, a API .NET — ver
 * `./routing.ts`). Roda SEMPRE no servidor (server-only): Server
 * Components, Route Handlers (BFF) e Server Actions. O token de admin/cliente
 * vive em cookie httpOnly e é encaminhado como Bearer aqui no servidor — o
 * browser nunca toca no token.
 */
/** Lido uma vez: trocar o roteamento de uma loja é mudar a env e reiniciar o BFF. */
const ROUTING = routingFromEnv()

/**
 * Código de erro da API. Vem do enum declarado no OpenAPI, então adicionar um
 * código no backend sem regenerar os tipos quebra o build — que é o ponto.
 */
export type ErrorCode =
  ApiV1Components['schemas']['ApiError']['code']

export type ValidationIssue = NonNullable<
  ApiV1Components['schemas']['ApiError']['issues']
>[number]

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    /**
     * CONTRATO — ramifique sobre isto. `message` é diagnóstico em pt-BR e
     * pode mudar sem versionamento da API.
     */
    public readonly code: ErrorCode,
    message: string,
    /** Valores para interpolar na tradução de `code`. */
    public readonly params?: Record<string, unknown>,
    public readonly issues?: unknown,
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

/** Espelha `errorCodeForStatus` do backend, para respostas sem `code`. */
function errorCodeForStatus(status: number): ErrorCode {
  if (status === 400) return 'VALIDATION_ERROR'
  if (status === 401) return 'AUTHENTICATION_REQUIRED'
  if (status === 403) return 'FORBIDDEN'
  if (status === 404) return 'NOT_FOUND'
  if (status === 409) return 'CONFLICT'
  if (status === 413) return 'PAYLOAD_TOO_LARGE'
  if (status === 429) return 'RATE_LIMITED'
  if (status >= 500) return 'INTERNAL_ERROR'
  return 'HTTP_ERROR'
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
  /**
   * Prazo da chamada em ms (padrão 8 s). Só sobe para operações que dependem de
   * um terceiro lento — gerar etiqueta no Melhor Envio paga, gera e consulta em
   * sequência. Leituras e o checkout seguem no padrão.
   */
  timeoutMs?: number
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

function buildUrl(path: ApiV1RequestPath, query?: Query, tenantHost?: string): string {
  const url = new URL(`${resolveApiBase(path, tenantHost, ROUTING)}${path}`)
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

  const res = await fetch(buildUrl(path, opts.query, forwardedRequest.tenantHost), {
    method: opts.method ?? 'GET',
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    cache: 'no-store',
    signal: AbortSignal.timeout(opts.timeoutMs ?? 8000),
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
    /*
     * Sem `code` no corpo (rota legada, proxy no caminho, resposta malformada)
     * derivamos do status. O consumidor sempre tem um código para ramificar —
     * nunca precisa recorrer ao texto da mensagem.
     */
    const code: ErrorCode =
      typeof structuredError?.code === 'string'
        ? (structuredError.code as ErrorCode)
        : errorCodeForStatus(res.status)
    throw new ApiError(
      res.status,
      code,
      message,
      structuredError?.params,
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
