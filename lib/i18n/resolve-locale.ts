import type { NextRequest } from 'next/server'
import { DEFAULT_LOCALE, type Locale } from '@/types/i18n'
import { negotiateAcceptLanguage, negotiateLocale } from './negotiate'

/** Cookie de idioma escolhido na sessão. Legível no edge, sem I/O. */
export const LOCALE_COOKIE = 'FL_LOCALE'

/** Header interno com o locale já resolvido. NUNCA aceito do cliente. */
export const LOCALE_HEADER = 'x-fl-locale'

/**
 * Resolve o locale no EDGE — os níveis que não exigem banco.
 *
 * A cadeia completa tem seis níveis:
 *
 *   1. prefixo de path      ← aqui (quando a loja for multi-locale)
 *   2. preferência da conta ← no servidor (§ i18n/request.ts)
 *   3. cookie               ← aqui
 *   4. Accept-Language      ← aqui
 *   5. tenant.defaultLocale ← no servidor
 *   6. DEFAULT_LOCALE       ← aqui, como piso
 *
 * O middleware roda em TODA request não-estática, então só entram os níveis
 * baratos: leitura de cookie e parse de header. Nada de I/O.
 */
export function resolveLocaleFromRequest(request: NextRequest): Locale {
  const fromCookie = negotiateLocale(
    request.cookies.get(LOCALE_COOKIE)?.value,
  )
  if (fromCookie) return fromCookie

  const fromHeader = negotiateAcceptLanguage(
    request.headers.get('accept-language'),
  )
  if (fromHeader) return fromHeader

  return DEFAULT_LOCALE
}
