'use client'

import { createContext, useContext, type ReactNode } from 'react'
import { DEFAULT_LOCALE, type Locale, type StoreLocales } from '@/types/i18n'

/**
 * O idioma ativo e os idiomas da loja, para os client components da vitrine.
 *
 * NÃO é o `NextIntlClientProvider` — este contexto carrega dois valores, não
 * um catálogo. A vitrine resolve texto no SERVIDOR justamente para manter o
 * runtime ICU (~11,7 KB gzip) fora do bundle público (ADR-0010); montar o
 * provider aqui desfaria isso.
 *
 * O que os componentes de cliente precisam saber é só: em que idioma estou, e
 * quais existem. Com isso o header monta o seletor e os links preservam o
 * prefixo. Custo: dois campos.
 */
interface LocaleContextValue {
  locale: Locale
  store: StoreLocales
}

const FALLBACK: LocaleContextValue = {
  locale: DEFAULT_LOCALE,
  store: { default: DEFAULT_LOCALE, supported: [DEFAULT_LOCALE] },
}

const Context = createContext<LocaleContextValue>(FALLBACK)

export function LocaleProvider({
  locale,
  store,
  children,
}: LocaleContextValue & { children: ReactNode }) {
  return (
    <Context.Provider value={{ locale, store }}>{children}</Context.Provider>
  )
}

/**
 * Idioma ativo e idiomas da loja.
 *
 * Tem default em vez de lançar quando não há provider acima: componentes de
 * vitrine também são montados em teste e na prévia da tela Aparência, e um
 * throw ali transformaria "sem contexto de idioma" em tela branca. O default é
 * a loja monolíngue em português — que é o que quase toda loja é.
 */
export function useLocale(): LocaleContextValue {
  return useContext(Context)
}
