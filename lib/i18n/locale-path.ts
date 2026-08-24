import { DEFAULT_LOCALE, SUPPORTED_LOCALES, type Locale } from '@/types/i18n'

/**
 * O idioma na URL da vitrine.
 *
 * `/produtos` é português, `/en/produtos` é inglês, `/es/produtos` é espanhol.
 * O idioma padrão NÃO ganha prefixo: `/pt/produtos` e `/produtos` seriam duas
 * URLs para a mesma página, dividindo o SEO que a loja já acumulou e obrigando
 * a um redirect eterno de todo link antigo.
 *
 * O segmento é curto (`en`, `es`) e não a tag inteira (`en-US`, `es-419`).
 * Quem digita ou compartilha a URL não conhece códigos CLDR, e `es-419` num
 * link é ruído. A tag completa continua sendo a verdade interna — o segmento é
 * só como ela aparece.
 *
 * Módulo PURO de propósito: roda no edge (`proxy.ts`), no servidor (metadata,
 * sitemap) e no cliente (links do header). Nada de React, nada de `next/*`.
 */
const SEGMENT_OF: Readonly<Record<Locale, string>> = {
  'pt-BR': '',
  'en-US': 'en',
  'es-419': 'es',
}

const LOCALE_OF: ReadonlyMap<string, Locale> = new Map(
  SUPPORTED_LOCALES.filter((locale) => SEGMENT_OF[locale] !== '').map(
    (locale) => [SEGMENT_OF[locale], locale],
  ),
)

/** Segmento de URL de um idioma. Vazio para o padrão, que não é prefixado. */
export function localeSegment(locale: Locale): string {
  return SEGMENT_OF[locale] ?? ''
}

/** Idioma de um segmento de URL, ou `null` se não for um. */
export function localeFromSegment(segment: string): Locale | null {
  return LOCALE_OF.get(segment.toLowerCase()) ?? null
}

/**
 * Separa o prefixo de idioma do resto do caminho.
 *
 * `locale` é `null` quando não há prefixo — o que NÃO é o mesmo que
 * `DEFAULT_LOCALE`. A diferença importa: sem prefixo, o cookie e o
 * `Accept-Language` ainda decidem; com prefixo, a URL manda e nada mais opina.
 */
export function splitLocalePath(pathname: string): {
  locale: Locale | null
  pathname: string
} {
  const match = /^\/([^/]+)(\/.*)?$/.exec(pathname)
  if (!match) return { locale: null, pathname }

  const locale = localeFromSegment(match[1])
  if (!locale) return { locale: null, pathname }

  return { locale, pathname: match[2] || '/' }
}

/**
 * Caminho de uma página num idioma.
 *
 * Idempotente: recebe caminho com ou sem prefixo e devolve o do idioma pedido.
 * É o que permite chamar a função no `href` de um link sem antes descobrir em
 * que idioma a página atual está.
 */
export function localePath(pathname: string, locale: Locale): string {
  const { pathname: clean } = splitLocalePath(pathname)
  const segment = localeSegment(locale)
  if (!segment) return clean
  return clean === '/' ? `/${segment}` : `/${segment}${clean}`
}

/**
 * Caminhos alternativos de uma página, para `hreflang`.
 *
 * Só faz sentido nos idiomas que a LOJA oferece: anunciar um alternativo que
 * serve o mesmo português é pior do que não anunciar nada — o Google trata
 * como conteúdo duplicado.
 */
export function localeAlternates(
  pathname: string,
  locales: readonly Locale[],
): Record<Locale, string> {
  const alternates = {} as Record<Locale, string>
  for (const locale of locales) {
    alternates[locale] = localePath(pathname, locale)
  }
  return alternates
}

/** O idioma padrão da plataforma, reexportado para quem já importa daqui. */
export { DEFAULT_LOCALE }
