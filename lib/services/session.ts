import { SignJWT, jwtVerify } from 'jose'
import type { SessionPayload } from '@/types/user'

/**
 * Assinatura/verificação do JWT de sessão usando `jose`.
 * `jose` é compatível com o Edge Runtime, então este módulo pode ser usado
 * tanto no middleware quanto nos Route Handlers (Node).
 */
export const SESSION_COOKIE = 'flora_session'
const SESSION_DURATION = '8h'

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

export async function signSession(payload: SessionPayload): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(payload.sub)
    .setIssuedAt()
    .setExpirationTime(SESSION_DURATION)
    .sign(getSecretKey())
}

export async function verifySession(
  token: string | undefined,
): Promise<SessionPayload | null> {
  if (!token) return null
  try {
    const { payload } = await jwtVerify(token, getSecretKey())
    return {
      sub: String(payload.sub),
      name: String(payload.name),
      email: String(payload.email),
      role: payload.role as SessionPayload['role'],
    }
  } catch {
    return null
  }
}
