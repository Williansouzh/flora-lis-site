import { LOCALE_COOKIE } from './resolve-locale'
import type { Locale } from '@/types/i18n'

/** Um ano: a escolha de idioma de quem volta à loja não muda toda semana. */
const ONE_YEAR = 60 * 60 * 24 * 365

/**
 * Guarda o idioma escolhido para a PRÓXIMA visita.
 *
 * Não afeta a navegação atual — nessa quem manda é o prefixo da URL. Serve
 * para quando o visitante voltar pela raiz, sem prefixo: aí o cookie é o
 * nível 3 da cadeia (ver `resolve-locale`) e evita que ele caia de novo no
 * idioma do navegador, que já disse não querer.
 *
 * Vive fora do componente porque escrever em `document.cookie` é mutação, e o
 * compilador do React barra mutação dentro do corpo de um componente.
 */
export function rememberLocale(locale: Locale): void {
  const parts = [
    `${LOCALE_COOKIE}=${locale}`,
    'path=/',
    `max-age=${ONE_YEAR}`,
    'samesite=lax',
  ]
  // `secure` em HTTP faria o browser DESCARTAR o cookie — em dev, seria como
  // não gravar nada.
  if (window.location.protocol === 'https:') parts.push('secure')
  document.cookie = parts.join('; ')
}
