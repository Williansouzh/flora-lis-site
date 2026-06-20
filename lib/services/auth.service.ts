import 'server-only'
import bcrypt from 'bcryptjs'
import { cookies } from 'next/headers'
import { userRepository } from '@/lib/repositories'
import type { SafeAdminUser, SessionPayload } from '@/types/user'
import { SESSION_COOKIE, signSession, verifySession } from './session'

/**
 * Regras de negócio de autenticação do admin.
 *
 * Decisão de arquitetura: usamos JWT em cookie httpOnly (via `jose`) em vez de
 * NextAuth. Justificativa: sem banco de dados nesta fase, o fluxo de
 * credentials é trivial; `jose` é compatível com Edge (middleware) e nos dá
 * controle total sobre o cookie e o payload, com menos dependências e
 * configuração. A troca para NextAuth no futuro fica isolada nesta camada.
 */

/** Valida e-mail/senha contra o repositório. Retorna a versão segura do user. */
export async function authenticate(
  email: string,
  password: string,
): Promise<SafeAdminUser | null> {
  const user = await userRepository.findByEmail(email)
  if (!user) return null

  const valid = await bcrypt.compare(password, user.passwordHash)
  if (!valid) return null

  // Nunca retornamos o passwordHash.
  const { passwordHash: _hash, ...safe } = user
  return safe
}

/** Cria a sessão e grava o cookie httpOnly. */
export async function createUserSession(user: SafeAdminUser): Promise<void> {
  const payload: SessionPayload = {
    sub: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
  }
  const token = await signSession(payload)
  const cookieStore = await cookies()
  cookieStore.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 8,
  })
}

export async function destroySession(): Promise<void> {
  const cookieStore = await cookies()
  cookieStore.delete(SESSION_COOKIE)
}

/** Lê a sessão atual a partir do cookie. Use em páginas/Route Handlers. */
export async function getCurrentSession(): Promise<SessionPayload | null> {
  const cookieStore = await cookies()
  const token = cookieStore.get(SESSION_COOKIE)?.value
  return verifySession(token)
}

/** Qualquer usuário autenticado (master ou gerente) tem acesso ao admin. */
export async function requireAdminSession(): Promise<SessionPayload | null> {
  const session = await getCurrentSession()
  if (!session) return null
  return session.role === 'master' || session.role === 'gerente'
    ? session
    : null
}
