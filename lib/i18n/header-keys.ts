/**
 * Chaves de texto do header, num lugar só.
 *
 * Módulo PURO — e é o ponto. O header é montado de dois lados: a vitrine
 * resolve no servidor (`serverLabels`), a prévia da tela Aparência resolve no
 * cliente (o painel tem o provider). O resolvedor do servidor é `server-only`,
 * então a lista não pode morar lá: um client component que a importasse
 * quebraria o build.
 *
 * Com duas listas, a prévia mostraria a chave crua sempre que alguém
 * acrescentasse texto ao header — e ninguém olha a prévia por causa disso.
 */
import type { LocaleNames } from '@/types/i18n'

export const HEADER_NAV_KEYS = [
  'home',
  'products',
  'customOrder',
  'events',
  'about',
  'account',
] as const

export const HEADER_TEXT_KEYS = [
  'mainNav',
  'mobileNav',
  'search',
  'openCart',
  'openCartOne',
  'openCartOther',
  'openMenu',
  'closeMenu',
  'language',
] as const

/** Chaves do rodapé. Mesma razão de estarem aqui: ver acima. */
export const FOOTER_KEYS = [
  'nav',
  'navTitle',
  'catalog',
  'events',
  'about',
  'orders',
  'contactTitle',
  'contactFallback',
  'hoursTitle',
  'hoursFallback',
  'tagline',
  'privacy',
  'platform',
  'admin',
] as const

/**
 * Os textos prontos, do jeito que o header e o rodapé os recebem.
 *
 * O TIPO vive aqui, e não junto do componente, por causa da fronteira que o
 * `architecture:check` protege: `lib/` não pode depender de `components/`, e o
 * resolvedor em `lib/i18n/server-labels` precisa declarar o que devolve.
 */
export interface SiteHeaderLabels {
  nav: Record<(typeof HEADER_NAV_KEYS)[number], string>
  mainNav: string
  mobileNav: string
  search: string
  openCart: string
  openCartOne: string
  openCartOther: string
  openMenu: string
  closeMenu: string
  language: string
  /**
   * Nome de cada idioma que a LOJA oferece, curto e por extenso. O seletor usa
   * o curto no botão e o extenso na lista — ver `LocaleSwitcher`.
   */
  localeNames: Record<string, LocaleNames>
}

export type SiteFooterLabels = Record<(typeof FOOTER_KEYS)[number], string> & {
  /** Já formatado: o ano e o nome da loja só existem em runtime. */
  copyright: string
}
