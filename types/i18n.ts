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
