'use client'

import { useTranslations } from 'next-intl'
import {
  FOOTER_KEYS,
  HEADER_NAV_KEYS,
  HEADER_TEXT_KEYS,
} from '@/lib/i18n/header-keys'
import { SUPPORTED_LOCALES } from '@/types/i18n'
import type { SiteHeaderLabels } from './site-header'
import type { SiteFooterLabels } from './site-footer'

/**
 * Os mesmos textos do header, resolvidos no CLIENTE.
 *
 * Serve um lugar só: a prévia da tela Aparência, que monta a vitrine dentro do
 * painel. Lá o `NextIntlClientProvider` já existe e o runtime ICU já foi pago,
 * então buscar do servidor seria trabalho a mais para chegar ao mesmo texto.
 *
 * A vitrine de verdade continua usando `siteHeaderLabels()` — ver ADR-0010.
 */
export function useSiteHeaderLabels(): SiteHeaderLabels {
  const nav = useTranslations('storefront.nav')
  const header = useTranslations('storefront.header')
  const short = useTranslations('locales.short')
  const full = useTranslations('locales')

  return {
    nav: Object.fromEntries(
      HEADER_NAV_KEYS.map((key) => [key, nav(key)]),
    ) as SiteHeaderLabels['nav'],
    ...(Object.fromEntries(
      HEADER_TEXT_KEYS.map((key) => [key, header(key)]),
    ) as Omit<SiteHeaderLabels, 'nav' | 'localeNames'>),
    /*
     * Todos os idiomas da plataforma, e não os da loja: a prévia mostra o
     * header como ele fica, e quem está na tela Aparência quer ver o seletor
     * mesmo antes de ativar um segundo idioma.
     */
    localeNames: Object.fromEntries(
      SUPPORTED_LOCALES.map((code) => [
        code,
        { short: short(code), full: full(code) },
      ]),
    ),
  }
}

/** Idem para o rodapé — mesma razão: a prévia da tela Aparência. */
export function useSiteFooterLabels(storeName: string): SiteFooterLabels {
  const t = useTranslations('storefront.footer')
  return {
    ...(Object.fromEntries(FOOTER_KEYS.map((key) => [key, t(key)])) as Omit<
      SiteFooterLabels,
      'copyright'
    >),
    copyright: t('copyright', {
      year: new Date().getFullYear(),
      store: storeName,
    }),
  }
}
