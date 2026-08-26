/**
 * Locales suportados no frontend.
 *
 * ESPELHA `api/src/common/i18n/locales.ts`. A união chega tipada pelo pipeline
 * OpenAPI (`types/generated/api-v1.d.ts`) assim que o enum for declarado nos
 * DTOs; até lá esta lista é a fonte no frontend e as duas precisam concordar —
 * o gate de i18n no CI verifica a igualdade.
 */
export const SUPPORTED_LOCALES = ['pt-BR', 'en-US', 'es-419'] as const
export type Locale = (typeof SUPPORTED_LOCALES)[number]

export const DEFAULT_LOCALE: Locale = 'pt-BR'

export function isSupportedLocale(value: unknown): value is Locale {
  return (
    typeof value === 'string' &&
    (SUPPORTED_LOCALES as readonly string[]).includes(value)
  )
}

/**
 * Idiomas EM QUE UMA LOJA responde.
 *
 * Não confundir com `SUPPORTED_LOCALES`, que é o que a PLATAFORMA sabe falar.
 * Uma loja monolíngue tem um item aqui, e é isso que esconde o seletor de
 * idioma da vitrine e suprime o `hreflang` — anunciar um alternativo que serve
 * o mesmo português conta como conteúdo duplicado para o Google.
 */
export interface StoreLocales {
  default: Locale
  supported: Locale[]
}

/**
 * Normaliza os idiomas de uma loja, com fallback monolíngue.
 *
 * Vive aqui, e não no repositório, porque o repositório é `server-only` e o
 * seletor de idioma é um client component — precisa do tipo e do fallback do
 * outro lado da fronteira.
 *
 * O fallback não é zelo: a API antiga não devolvia este campo, e uma vitrine
 * que quebrasse por causa disso ficaria fora do ar por uma questão de idioma.
 * Sem informação, a loja é o que sempre foi — só português.
 */
export function normalizeStoreLocales(value: unknown): StoreLocales {
  const raw = value as Partial<StoreLocales> | null | undefined
  const fallback = isSupportedLocale(raw?.default)
    ? raw.default
    : DEFAULT_LOCALE
  const supported = (raw?.supported ?? []).filter(isSupportedLocale)
  return {
    default: fallback,
    supported: supported.includes(fallback)
      ? supported
      : [fallback, ...supported],
  }
}

/**
 * Nome de um idioma nas duas formas que a interface usa.
 *
 * Vive aqui — e não junto do seletor — pela fronteira que o
 * `architecture:check` protege: quem RESOLVE os nomes é `lib/i18n`, que não
 * pode importar de `components/`.
 */
export interface LocaleNames {
  /** `PT`, `EN` — cabe no header ao lado da busca e do carrinho. */
  short: string
  /** `Português (Brasil)` — a lista aberta tem espaço para o nome inteiro. */
  full: string
}
