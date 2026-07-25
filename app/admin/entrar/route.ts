import { NextResponse, type NextRequest } from 'next/server'
import { cookies } from 'next/headers'
import { SESSION_COOKIE, isSecureCookie, verifySession } from '@/lib/services/session'
import {
  ADMIN_CSRF_COOKIE,
  ADMIN_CSRF_MAX_AGE,
  createAdminCsrfToken,
} from '@/lib/security/admin-csrf'

const SESSION_MAX_AGE = 60 * 60 * 8

/**
 * Troca de token do modo suporte (impersonation). O superadmin abre esta rota
 * NO HOST da loja com o token de suporte; validamos a assinatura/expiração e,
 * se for um master válido, gravamos a sessão (cookie same-host — funciona no
 * subdomínio, sem cookie cross-domínio) e caímos no painel.
 *
 * O token é curto (15min) e só é obtido pelo superadmin via endpoint auditado —
 * só um JWT legítimo do próprio segredo consegue criar a sessão aqui.
 */
export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get('t') ?? ''
  const session = await verifySession(token)

  if (!session || session.role !== 'master') {
    return NextResponse.redirect(new URL('/admin/login', request.url))
  }

  const store = await cookies()
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: isSecureCookie(),
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_MAX_AGE,
  })
  store.set(ADMIN_CSRF_COOKIE, createAdminCsrfToken(), {
    secure: isSecureCookie(),
    sameSite: 'lax',
    path: '/',
    maxAge: ADMIN_CSRF_MAX_AGE,
  })

  return NextResponse.redirect(new URL('/admin/dashboard', request.url))
}
