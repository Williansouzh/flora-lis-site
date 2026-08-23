import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'
import { apiFetch, ApiError } from '@/lib/api/client'
import { withAdminSession } from '@/lib/api/route-helpers'
import { LOCALE_COOKIE } from '@/lib/i18n/resolve-locale'
import { SESSION_COOKIE, isSecureCookie } from '@/lib/services/session'
import { isSupportedLocale } from '@/types/i18n'

const SESSION_MAX_AGE = 60 * 60 * 8

/**
 * Troca o idioma do painel para o próprio operador.
 *
 * A preferência viaja no JWT — o `proxy.ts` a lê no edge, sem consultar o
 * banco — então o token atual, assinado com o valor anterior, precisa ser
 * reemitido. A API devolve um token novo e ele é gravado aqui, na mesma
 * resposta: sem isso o operador salvaria a preferência e continuaria vendo o
 * idioma antigo até a sessão expirar.
 *
 * O cookie `FL_LOCALE` acompanha para que o edge acerte já na PRÓXIMA request,
 * antes de o servidor abrir o token.
 */
export const PATCH = withAdminSession(async ({ request }) => {
  const body = (await request.json()) as { locale?: string | null }
  const locale = body.locale ?? null

  if (locale !== null && !isSupportedLocale(locale)) {
    throw new ApiError(400, 'I18N_UNSUPPORTED_LOCALE', 'Idioma inválido.', {
      locale,
    })
  }

  const result = await apiFetch<{ accessToken?: string }>('/auth/admin/locale', {
    method: 'PATCH',
    auth: 'admin',
    body: { locale },
  })

  const store = await cookies()
  if (result.accessToken) {
    store.set(SESSION_COOKIE, result.accessToken, {
      httpOnly: true,
      secure: isSecureCookie(),
      sameSite: 'strict',
      path: '/',
      maxAge: SESSION_MAX_AGE,
    })
  }

  if (locale) {
    store.set(LOCALE_COOKIE, locale, {
      secure: isSecureCookie(),
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 365,
    })
  } else {
    store.delete(LOCALE_COOKIE)
  }

  return new NextResponse(null, { status: 204 })
})
