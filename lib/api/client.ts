import 'server-only'
import { cookies } from 'next/headers'
import { SESSION_COOKIE } from '@/lib/services/session'
import { CUSTOMER_COOKIE } from '@/lib/services/customer-session'

/**
 * Cliente HTTP da API NestJS. Roda SEMPRE no servidor (server-only): Server
 * Components, Route Handlers (BFF) e Server Actions. O token de admin/cliente
 * vive em cookie httpOnly e é encaminhado como Bearer aqui no servidor — o
 * browser nunca toca no token.
 */
const API_URL = process.env.API_URL ?? 'http://localhost:4000/api'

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

type Query = Record<string, string | number | boolean | undefined>

interface ApiFetchOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  body?: unknown
  query?: Query
  /** 'admin' → encaminha o cookie de admin; 'customer' → o de cliente. */
  auth?: 'admin' | 'customer'
  /** Token explícito (sobrepõe `auth`). */
  token?: string
}

async function resolveToken(opts: ApiFetchOptions): Promise<string | undefined> {
  if (opts.token) return opts.token
  if (!opts.auth) return undefined
  const store = await cookies()
  const name = opts.auth === 'admin' ? SESSION_COOKIE : CUSTOMER_COOKIE
  return store.get(name)?.value
}

function buildUrl(path: string, query?: Query): string {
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
  path: string,
  opts: ApiFetchOptions = {},
): Promise<T> {
  const token = await resolveToken(opts)
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (token) headers.Authorization = `Bearer ${token}`

  const res = await fetch(buildUrl(path, opts.query), {
    method: opts.method ?? 'GET',
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    // Dados sempre frescos: o conteúdo é gerido pelo admin em tempo real.
    cache: 'no-store',
  })

  const data = await res.json().catch(() => null)

  if (!res.ok) {
    const message =
      (data && (data.error || data.message)) || 'Erro ao comunicar com a API.'
    throw new ApiError(res.status, message, data?.issues)
  }

  return data as T
}
