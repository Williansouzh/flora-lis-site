import 'server-only'
import { cookies } from 'next/headers'
import { apiFetch, ApiError } from '@/lib/api/client'
import type { SessionPayload } from '@/types/user'
import { SESSION_COOKIE, verifySession } from './session'

/**
 * Autenticação do admin. A validação de credenciais e a emissão do JWT são
 * feitas pela API NestJS; aqui apenas guardamos o token no cookie httpOnly
 * `flora_session` (mesmo segredo HS256, então o `proxy.ts` o valida no Edge).
 */

const SESSION_MAX_AGE = 60 * 60 * 8 // 8h (igual à expiração do token de admin)

interface LoginResponse {
  accessToken: string
  user: { id: string; name: string; email: string; role: string }
}

/**
 * Faz login na API e grava o cookie de sessão. Retorna `true` em caso de
 * sucesso, `false` para credenciais inválidas.
 */
export async function loginAdmin(
  email: string,
  password: string,
): Promise<boolean> {
  let data: LoginResponse
  try {
    data = await apiFetch<LoginResponse>('/auth/admin/login', {
      method: 'POST',
      body: { email, password },
    })
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) return false
    throw err
  }

  const cookieStore = await cookies()
  cookieStore.set(SESSION_COOKIE, data.accessToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_MAX_AGE,
  })
  return true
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

/** Qualquer admin autenticado (master ou gerente) tem acesso ao painel. */
export async function requireAdminSession(): Promise<SessionPayload | null> {
  const session = await getCurrentSession()
  if (!session) return null
  return session.role === 'master' || session.role === 'gerente'
    ? session
    : null
}
