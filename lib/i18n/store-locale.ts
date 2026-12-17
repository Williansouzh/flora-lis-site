import { isPlatformHost, isSharedPath, PLATFORM_PREFIX } from '@/lib/platform-host'
import type { Locale, StoreLocales } from '@/types/i18n'

/**
 * O idioma da VITRINE nunca sai dos idiomas que a loja oferece.
 *
 * A cadeia do edge (prefixo → cookie → Accept-Language) só sabe o que a
 * PLATAFORMA fala. Sem este passo, uma loja monolíngue em português abria em
 * inglês para quem tem o navegador em inglês — com o seletor de idioma
 * escondido, o visitante nem tinha como voltar.
 */
export function clampToStoreLocales(locale: Locale, store: StoreLocales): Locale {
  return store.supported.includes(locale) ? locale : store.default
}

/**
 * `true` quando a request é da vitrine de uma loja — o único lugar onde os
 * idiomas da loja mandam. Painel e API seguem a conta; a landing da
 * plataforma tem os próprios idiomas.
 */
export function isStorefrontRequest(
  pathname: string,
  host: string | null | undefined,
): boolean {
  if (isSharedPath(pathname)) return false
  if (pathname === PLATFORM_PREFIX || pathname.startsWith(`${PLATFORM_PREFIX}/`)) return false
  return !isPlatformHost(host)
}
