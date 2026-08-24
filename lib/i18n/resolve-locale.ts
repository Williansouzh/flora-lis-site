import type { NextRequest } from 'next/server'
import { DEFAULT_LOCALE, type Locale } from '@/types/i18n'
import { negotiateAcceptLanguage, negotiateLocale } from './negotiate'

/** Cookie de idioma escolhido na sessão. Legível no edge, sem I/O. */
export const LOCALE_COOKIE = 'FL_LOCALE'

/** Header interno com o locale já resolvido. NUNCA aceito do cliente. */
export const LOCALE_HEADER = 'x-fl-locale'

/**
 * Marca que o locale veio do PREFIXO DA URL, e não do cookie ou do navegador.
 *
 * Existe por causa de uma inversão de precedência: a preferência da conta
 * (nível 2) vence o cookie e o `Accept-Language`, e é o certo — é escolha
 * durável, atravessa dispositivos. Mas ela NÃO pode vencer a URL. Uma lojista
 * com o painel em inglês que abre `/produtos` da própria vitrine está olhando
 * a página como o cliente brasileiro a vê; servir inglês ali tornaria a
 * prévia mentirosa. E um link `/es/produtos` compartilhado precisa abrir em
 * espanhol para quem quer que clique.
 *
 * Como o `x-fl-locale` sozinho não diz de onde veio, este header carrega a
 * origem. Assim como ele, NUNCA é aceito do cliente.
 */
export const LOCALE_PINNED_HEADER = 'x-fl-locale-pinned'

/**
 * Caminho da request SEM o prefixo de idioma.
 *
 * O Next não entrega o pathname aos server components — `headers()` traz o que
 * o proxy pôs, e nada mais. O `generateMetadata` da vitrine precisa dele para
 * montar os `hreflang`: cada alternativo é a MESMA página noutro idioma, e sem
 * saber que página é não há o que declarar.
 *
 * Como os outros dois, nunca é aceito do cliente.
 */
export const PATHNAME_HEADER = 'x-fl-pathname'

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
export function resolveLocaleFromRequest(
  request: NextRequest,
  fromPath: Locale | null = null,
): Locale {
  // Nível 1: a URL manda. Ver `LOCALE_PINNED_HEADER`.
  if (fromPath) return fromPath

  const fromCookie = negotiateLocale(request.cookies.get(LOCALE_COOKIE)?.value)
  if (fromCookie) return fromCookie

  const fromHeader = negotiateAcceptLanguage(
    request.headers.get('accept-language'),
  )
  if (fromHeader) return fromHeader

  return DEFAULT_LOCALE
}
