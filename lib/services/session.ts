import { jwtVerify } from 'jose'
import type { SessionPayload } from '@/types/user'

/**
 * Verificação de JWT (`jose`, compatível com Edge) dos tokens emitidos pela
 * API NestJS. Usa o mesmo `AUTH_SECRET` (HS256), por isso o middleware e os
 * Route Handlers conseguem validar a sessão sem falar com a API.
 */
export const SESSION_COOKIE = 'flora_session'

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
    }
  } catch {
    return null
  }
}

/**
 * Verifica a sessão de ADMIN. Recusa tokens de cliente (role !== admin) — é o
 * que protege o /admin/* no `proxy.ts` contra um token de cliente válido.
 */
export async function verifySession(
  token: string | undefined,
): Promise<SessionPayload | null> {
  const payload = await verifyToken(token)
  if (!payload) return null
  if (payload.role !== 'master' && payload.role !== 'gerente') return null
  return {
    sub: payload.sub,
    name: payload.name,
    email: payload.email,
    role: payload.role as SessionPayload['role'],
  }
}
