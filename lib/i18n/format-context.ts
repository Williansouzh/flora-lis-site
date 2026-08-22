import { DEFAULT_LOCALE, type Locale } from '@/types/i18n'

/**
 * Os dois eixos que a formatação precisa, e que NÃO são a mesma coisa.
 *
 *  - `locale`   → de quem LÊ. Governa separador decimal, ordem da data,
 *                 nome do mês, regra de plural.
 *  - `currency` → da LOJA. Governa o símbolo do preço.
 *  - `timeZone` → da LOJA. Governa em que dia/hora um instante caiu.
 *
 * Misturar os dois é o bug caro: `Intl.NumberFormat('en-US', {currency:'BRL'})`
 * devolve "R$ 1,234.56" — agrupamento inglês, moeda brasileira. Correto. Se a
 * moeda seguisse o idioma, o mesmo produto passaria a exibir "$1,234.56" para
 * um leitor em inglês, sem que ninguém tivesse convertido nada.
 */
export interface FormatContext {
  locale: Locale
  currency: string
  timeZone: string
}

/**
 * Valores históricos da plataforma. Usados apenas onde não há loja resolvida
 * (build, prerender, teste) — são exatamente o que estava cravado no código
 * antes, então nenhuma tela muda de comportamento por cair aqui.
 */
export const FALLBACK_FORMAT_CONTEXT: FormatContext = {
  locale: DEFAULT_LOCALE,
  currency: 'BRL',
  timeZone: 'America/Sao_Paulo',
}
