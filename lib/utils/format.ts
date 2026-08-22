import {
  FALLBACK_FORMAT_CONTEXT,
  type FormatContext,
} from '@/lib/i18n/format-context'

/*
 * Formatação localizada.
 *
 * Toda função aceita um `FormatContext` OPCIONAL. Omitir usa os valores
 * históricos da plataforma (pt-BR / BRL / America/Sao_Paulo) — o que mantém os
 * ~155 call sites existentes com o comportamento exato de antes enquanto
 * migram, um por um, para o contexto real da loja.
 *
 * O ponto é que o eixo agora EXISTE e é explícito: quem precisa da moeda da
 * loja passa o contexto e recebe a moeda da loja. Antes não havia como.
 */

/*
 * Construir um Intl.*Format é caro; formatar com ele é barato. Sem cache, uma
 * tabela de 50 pedidos com 3 colunas formatadas constrói 150 formatadores por
 * render. A chave inclui todas as opções que variam.
 */
const numberFormats = new Map<string, Intl.NumberFormat>()
const dateFormats = new Map<string, Intl.DateTimeFormat>()

function numberFormat(
  locale: string,
  options: Intl.NumberFormatOptions,
): Intl.NumberFormat {
  const key = `${locale}|${JSON.stringify(options)}`
  let format = numberFormats.get(key)
  if (!format) {
    format = new Intl.NumberFormat(locale, options)
    numberFormats.set(key, format)
  }
  return format
}

function dateFormat(
  locale: string,
  options: Intl.DateTimeFormatOptions,
): Intl.DateTimeFormat {
  const key = `${locale}|${JSON.stringify(options)}`
  let format = dateFormats.get(key)
  if (!format) {
    format = new Intl.DateTimeFormat(locale, options)
    dateFormats.set(key, format)
  }
  return format
}

/**
 * Converte centavos na moeda DA LOJA, formatada para o leitor.
 *
 * Nenhuma conversão de câmbio acontece — o valor é o mesmo, só a apresentação
 * muda. `formatCurrency(123456, { locale: 'en-US', currency: 'BRL' })` devolve
 * "R$ 1,234.56": agrupamento do leitor, moeda da loja.
 */
export function formatCurrency(
  cents: number,
  ctx: FormatContext = FALLBACK_FORMAT_CONTEXT,
): string {
  return numberFormat(ctx.locale, {
    style: 'currency',
    currency: ctx.currency,
  }).format(cents / 100)
}

/** Data por extenso: 20 de junho de 2026. */
export function formatDate(
  iso: string,
  ctx: FormatContext = FALLBACK_FORMAT_CONTEXT,
): string {
  return dateFormat(ctx.locale, {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    timeZone: ctx.timeZone,
  }).format(new Date(iso))
}

/** Data numérica curta: 20/06/2026. */
export function formatDateShort(
  iso: string,
  ctx: FormatContext = FALLBACK_FORMAT_CONTEXT,
): string {
  return dateFormat(ctx.locale, {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: ctx.timeZone,
  }).format(new Date(iso))
}

/**
 * Data + hora: 20/06/2026 14:30.
 *
 * O fuso é o DA LOJA, e não o do navegador de quem abriu a tela. Um lojista de
 * São Paulo consultando o painel de Lisboa precisa ver o horário em que o
 * pedido entrou NA LOJA — senão o pedido das 22h de ontem aparece como de hoje
 * e o painel passa a discordar do relatório.
 */
export function formatDateTime(
  iso: string,
  ctx: FormatContext = FALLBACK_FORMAT_CONTEXT,
): string {
  return dateFormat(ctx.locale, {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: ctx.timeZone,
  }).format(new Date(iso))
}

/** Número simples, com o agrupamento do leitor. */
export function formatNumber(
  value: number,
  ctx: FormatContext = FALLBACK_FORMAT_CONTEXT,
  options: Intl.NumberFormatOptions = {},
): string {
  return numberFormat(ctx.locale, options).format(value)
}

/** Percentual. `0.15` → "15%". */
export function formatPercent(
  ratio: number,
  ctx: FormatContext = FALLBACK_FORMAT_CONTEXT,
  fractionDigits = 0,
): string {
  return numberFormat(ctx.locale, {
    style: 'percent',
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(ratio)
}

/** Aplica máscara de telefone brasileiro: (11) 99999-9999. */
export function maskPhone(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 11)
  if (digits.length <= 2) return digits
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`
  if (digits.length <= 10)
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`
}

/** Aplica máscara de CEP: 99999-999. */
export function maskZipCode(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 8)
  if (digits.length <= 5) return digits
  return `${digits.slice(0, 5)}-${digits.slice(5)}`
}

export function onlyDigits(value: string): string {
  return value.replace(/\D/g, '')
}

/** Gera um slug a partir de um texto (remove acentos, espaços viram hífens). */
export function slugify(text: string): string {
  return text
    .toString()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
}

/**
 * Pluraliza sem o "(s)". "3 pedido(s)" é linguagem de formulário de banco —
 * numa tela que o lojista abre 30 vezes por dia, lê como software inacabado.
 *
 *   plural(1, 'pedido')            → "1 pedido"
 *   plural(3, 'pedido')            → "3 pedidos"
 *   plural(2, 'cupom', 'cupons')   → "2 cupons"
 *
 * ATENÇÃO — esta função implementa a regra do PORTUGUÊS (singular só no 1).
 * Coincide com o inglês, mas não com a maioria dos idiomas. É ponte até o
 * texto correspondente virar mensagem ICU no catálogo:
 *
 *   "{count, plural, =0 {Nenhum pedido} one {# pedido} other {# pedidos}}"
 *
 * Não usar em texto novo — o ICU já cobre o caso, inclusive o zero, e aplica
 * as regras CLDR do locale ativo em vez de assumir uma.
 *
 * @deprecated Preferir a mensagem ICU do catálogo.
 */
export function plural(
  count: number,
  singular: string,
  pluralForm = `${singular}s`,
): string {
  return `${count} ${count === 1 ? singular : pluralForm}`
}
