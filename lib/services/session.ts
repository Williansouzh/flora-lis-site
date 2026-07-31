import { jwtVerify } from 'jose'
import type { SessionPayload } from '@/types/user'

/**
 * Verificação de JWT (`jose`, compatível com Edge) dos tokens emitidos pela
 * API NestJS. Usa o mesmo `AUTH_SECRET` (HS256), por isso o middleware e os
 * Route Handlers conseguem validar a sessão sem falar com a API.
 */
export const SESSION_COOKIE = 'flora_session'

/**
 * Define se os cookies de sessão levam o flag `Secure`. Por padrão é `true` em
 * produção (o navegador só envia o cookie via HTTPS). Se o site ainda roda sem
 * TLS (HTTP puro), um cookie Secure é DESCARTADO pelo navegador e o login entra
 * em loop — nesse caso defina `COOKIE_SECURE=false` no .env até configurar HTTPS.
 */
export function isSecureCookie(): boolean {
  if (process.env.COOKIE_SECURE === 'false') {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('COOKIE_SECURE=false não é permitido em produção.')
    }
    return false
  }
  if (process.env.COOKIE_SECURE === 'true') return true
  return process.env.NODE_ENV === 'production'
}

function getSecretKey(): Uint8Array {
  const secret = process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET
  if (!secret) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error(
        'AUTH_SECRET (ou NEXTAUTH_SECRET) não definido. Configure no .env.',
      )
    }
    // Fallback APENAS para desenvolvimento — defina AUTH_SECRET em produção.
    return new TextEncoder().encode('flora-lis-dev-secret-change-me')
  }
  return new TextEncoder().encode(secret)
}

export interface TokenPayload {
  sub: string
  name: string
  email: string
  role: string
  tenantId?: string
  impersonatedBy?: string
}

/** Verifica e decodifica qualquer token válido emitido pela API. */
export async function verifyToken(
  token: string | undefined,
): Promise<TokenPayload | null> {
  if (!token) return null
  try {
    const { payload } = await jwtVerify(token, getSecretKey())
    return {
      sub: String(payload.sub),
      name: String(payload.name),
      email: String(payload.email),
      role: String(payload.role),
      tenantId:
        typeof payload.tenantId === 'string' ? payload.tenantId : undefined,
      impersonatedBy:
        typeof payload.impersonatedBy === 'string'
          ? payload.impersonatedBy
          : undefined,
    }
  } catch {
    return null
  }
}

/**
 * Verifica a sessão de ADMIN. Recusa tokens de cliente (role !== admin) — é o
 * que protege o /admin/* no `proxy.ts` contra um token de cliente válido.
 */
const ADMIN_ROLES = ['superadmin', 'master', 'gerente'] as const

export async function verifySession(
  token: string | undefined,
): Promise<SessionPayload | null> {
  const payload = await verifyToken(token)
  if (!payload) return null
  if (!(ADMIN_ROLES as readonly string[]).includes(payload.role)) return null
  return {
    sub: payload.sub,
    name: payload.name,
    email: payload.email,
    role: payload.role as SessionPayload['role'],
    tenantId: payload.tenantId,
    impersonatedBy: payload.impersonatedBy,
  }
}
