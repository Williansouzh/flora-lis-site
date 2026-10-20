import 'server-only'
import { cookies } from 'next/headers'
import { apiFetch, ApiError } from '@/lib/api/client'
import type { SessionPayload } from '@/types/user'
import { SESSION_COOKIE, isSecureCookie, verifySession } from './session'
import {
  ADMIN_CSRF_COOKIE,
  ADMIN_CSRF_MAX_AGE,
  createAdminCsrfToken,
} from '@/lib/security/admin-csrf'

/**
 * Autenticação do admin. A validação de credenciais e a emissão do JWT são
 * feitas pela API NestJS; aqui apenas guardamos o token no cookie httpOnly
 * `flora_session` (mesmo segredo HS256, então o `proxy.ts` o valida no Edge).
 */

const SESSION_MAX_AGE = 60 * 60 * 8 // 8h (igual à expiração do token de admin)

interface LoginResponse {
  accessToken?: string
  user?: { id: string; name: string; email: string; role: string }
  requiresTwoFactor?: boolean
  pendingToken?: string
}

export type LoginResult =
  | { status: 'ok'; role: string }
  | { status: 'invalid_credentials' }
  | { status: 'two_factor_required'; pendingToken: string }
  /** Loja suspensa/indisponível pela plataforma — 403 do resolvedor de tenant. */
  | { status: 'store_unavailable'; message: string }

/**
 * Faz login na API. Retorna:
 * - `ok` → sessão gravada no cookie
 * - `invalid_credentials` → credenciais erradas
 * - `two_factor_required` → OTP enviado por email, pendingToken para 2ª etapa
 */
export async function loginAdmin(
  email: string,
  password: string,
): Promise<LoginResult> {
  let data: LoginResponse
  try {
    data = await apiFetch<LoginResponse>('/auth/admin/login', {
      method: 'POST',
      body: { email, password },
    })
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) {
      return { status: 'invalid_credentials' }
    }
    // O resolvedor de tenant devolve 403 quando a loja foi suspensa pela
    // plataforma. Vira mensagem clara no formulário em vez de página de erro.
    if (err instanceof ApiError && err.status === 403) {
      return {
        status: 'store_unavailable',
        message: err.message || 'Esta loja está indisponível no momento.',
      }
    }
    throw err
  }

  if (data.requiresTwoFactor && data.pendingToken) {
    return { status: 'two_factor_required', pendingToken: data.pendingToken }
  }

  if (data.accessToken) {
    const cookieStore = await cookies()
    cookieStore.set(SESSION_COOKIE, data.accessToken, {
      httpOnly: true,
      secure: isSecureCookie(),
      sameSite: 'lax',
      path: '/',
      maxAge: SESSION_MAX_AGE,
    })
    setAdminCsrfCookie(cookieStore)
    return { status: 'ok', role: data.user?.role ?? '' }
  }

  return { status: 'invalid_credentials' }
}

interface VerifyOtpResponse {
  accessToken: string
}

/** Verifica o OTP da 2ª etapa e cria a sessão se válido. */
export async function verifyAdminOtp(
  pendingToken: string,
  code: string,
): Promise<{ status: 'ok'; role: string } | { status: 'invalid' }> {
  let data: VerifyOtpResponse
  try {
    data = await apiFetch<VerifyOtpResponse>('/auth/admin/verify-otp', {
      method: 'POST',
      body: { pendingToken, code },
    })
  } catch (err) {
    if (err instanceof ApiError && (err.status === 400 || err.status === 401)) {
      return { status: 'invalid' }
    }
    throw err
  }

  const cookieStore = await cookies()
  cookieStore.set(SESSION_COOKIE, data.accessToken, {
    httpOnly: true,
    secure: isSecureCookie(),
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_MAX_AGE,
  })
  setAdminCsrfCookie(cookieStore)
  const session = await verifySession(data.accessToken)
  return { status: 'ok', role: session?.role ?? '' }
}

/**
 * Entrada do app Minhas Lojas pelo QR code de "App móvel": troca o grant de
 * uso único pela sessão do painel, com os mesmos cookies do login.
 */
export async function exchangeAppPairing(
  code: string,
): Promise<{ status: 'ok' } | { status: 'invalid' }> {
  let data: VerifyOtpResponse
  try {
    data = await apiFetch<VerifyOtpResponse>('/auth/admin/app-pairing/exchange', {
      method: 'POST',
      body: { code },
    })
  } catch (err) {
    if (err instanceof ApiError && (err.status === 400 || err.status === 401)) {
      return { status: 'invalid' }
    }
    throw err
  }

  const cookieStore = await cookies()
  cookieStore.set(SESSION_COOKIE, data.accessToken, {
    httpOnly: true,
    secure: isSecureCookie(),
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_MAX_AGE,
  })
  setAdminCsrfCookie(cookieStore)
  return { status: 'ok' }
}

export async function destroySession(): Promise<void> {
  try {
    // O logout é server-side: incrementa a versão da sessão e invalida também
    // cópias do mesmo JWT em outros dispositivos. A remoção local do cookie
    // continua mesmo se a API estiver temporariamente indisponível.
    await apiFetch('/auth/admin/revoke-sessions', {
      method: 'POST',
      auth: 'admin',
    })
  } catch {
    // Best-effort; o navegador atual não deve ficar preso por falha de rede.
  }
  const cookieStore = await cookies()
  cookieStore.delete(SESSION_COOKIE)
  cookieStore.delete(ADMIN_CSRF_COOKIE)
}

function setAdminCsrfCookie(cookieStore: Awaited<ReturnType<typeof cookies>>): void {
  cookieStore.set(ADMIN_CSRF_COOKIE, createAdminCsrfToken(), {
    httpOnly: false,
    secure: isSecureCookie(),
    sameSite: 'strict',
    path: '/',
    maxAge: ADMIN_CSRF_MAX_AGE,
  })
}

/** Lê a sessão atual a partir do cookie. Use em páginas/Route Handlers. */
export async function getCurrentSession(): Promise<SessionPayload | null> {
  const cookieStore = await cookies()
  const token = cookieStore.get(SESSION_COOKIE)?.value
  return verifySession(token)
}

/** Qualquer admin autenticado (superadmin, master ou gerente). */
export async function requireAdminSession(): Promise<SessionPayload | null> {
  const session = await getCurrentSession()
  if (!session) return null
  return session.role === 'superadmin' ||
    session.role === 'master' ||
    session.role === 'gerente'
    ? session
    : null
}

/** Operadores do PDV/Caixa: admins da loja MAIS o operador de balcão (`caixa`). */
export async function requirePosSession(): Promise<SessionPayload | null> {
  const session = await getCurrentSession()
  if (!session) return null
  return session.role === 'superadmin' ||
    session.role === 'master' ||
    session.role === 'gerente' ||
    session.role === 'caixa'
    ? session
    : null
}

/** Somente o superadmin da plataforma (gestão de lojas/planos). */
export async function requireSuperAdminSession(): Promise<SessionPayload | null> {
  const session = await getCurrentSession()
  return session?.role === 'superadmin' ? session : null
}
