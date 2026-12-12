import 'server-only'
import { getTranslations } from 'next-intl/server'
import { SUPPORTED_LOCALES, type Locale } from '@/types/i18n'
import { PRODUCT_CATEGORIES, type ProductCategory } from '@/types/product'
import { normalizeHeader } from '@/lib/utils/csv-parse'
import {
  FOOTER_KEYS,
  HEADER_NAV_KEYS,
  HEADER_TEXT_KEYS,
  type SiteFooterLabels,
  type SiteHeaderLabels,
} from './header-keys'
import type {
  CustomOrderBudgetRange,
  CustomOrderColorPalette,
  CustomOrderContainer,
  CustomOrderFlowerPreference,
  CustomOrderOccasion,
  CustomOrderSize,
  CustomOrderStatus,
  CustomOrderRibbonPreset,
} from '@/types/custom-order'

/**
 * Rótulos resolvidos no SERVIDOR e entregues como props a um Client Component.
 *
 * Por que isto existe em vez de o client component simplesmente chamar
 * `useTranslations`:
 *
 * A vitrine é MONOLÍNGUE por padrão — multi-idioma é opt-in por loja
 * (ADR-0010), e quase nenhuma ativa. Um client component que importa
 * `next-intl` arrasta ~11,7 KB de runtime ICU para o bundle de TODO visitante
 * de TODA loja, inclusive as que nunca vão traduzir nada. Contra um teto de
 * 440 KB que existe para proteger Core Web Vitals, essa é a troca errada.
 *
 * No painel o cálculo é outro — sessão autenticada, sem CWV em jogo, folga de
 * ~80 KB — e lá o hook é usado à vontade.
 *
 * Quando uma loja ativar um segundo idioma (Bloco E), vale reavaliar: aí o
 * runtime no cliente passa a pagar por si.
 */
export type Labels<K extends string> = Readonly<Record<K, string>>

/**
 * Resolve um conjunto fechado de chaves de um namespace.
 *
 *   const labels = await serverLabels('products.categories', PRODUCT_CATEGORIES)
 *   <ProductFilters categoryLabels={labels} />
 */
export async function serverLabels<K extends string>(
  namespace: string,
  keys: readonly K[],
): Promise<Labels<K>> {
  // `getTranslations` tipa a chave como literal do catálogo; aqui ela vem de
  // uma lista em runtime (o enum), então o cast é inevitável. O gate de CI e o
  // teste de catálogo é que garantem que a chave existe.
  const t = (await getTranslations(namespace)) as unknown as (
    key: string,
  ) => string
  return Object.fromEntries(keys.map((key) => [key, t(key)])) as Labels<K>
}

/**
 * Rótulos do configurador de pedido personalizado.
 *
 * Vão juntos num objeto só porque o formulário da vitrine é client e precisa
 * dos sete de uma vez: sete props separadas seriam ruído no call site sem
 * ganho nenhum.
 */
/** Textos do FORMULÁRIO, ao lado dos rótulos dos enums. */
export const CUSTOM_ORDER_FORM_KEYS = [
  'success',
  'title',
  'name',
  'phone',
  'phonePlaceholder',
  'email',
  'occasion',
  'occasionNone',
  'container',
  'choose',
  'size',
  'palette',
  'flowers',
  'ribbon',
  'ribbonPlaceholder',
  'budget',
  'budgetUnknown',
  'date',
  'cardMessage',
  'notes',
] as const

export const CUSTOM_ORDER_PREVIEW_KEYS = ['label', 'hint', 'unavailable', 'note'] as const

export interface CustomOrderLabels {
  form: Labels<(typeof CUSTOM_ORDER_FORM_KEYS)[number]>
  occasion: Labels<CustomOrderOccasion>
  container: Labels<CustomOrderContainer>
  size: Labels<CustomOrderSize>
  colorPalette: Labels<CustomOrderColorPalette>
  flowerPreference: Labels<CustomOrderFlowerPreference>
  budget: Labels<CustomOrderBudgetRange>
  status: Labels<CustomOrderStatus>
  preview: Labels<(typeof CUSTOM_ORDER_PREVIEW_KEYS)[number]>
  ribbonPreset: Labels<CustomOrderRibbonPreset>
}

export async function customOrderLabels(keys: {
  occasion: readonly CustomOrderOccasion[]
  container: readonly CustomOrderContainer[]
  size: readonly CustomOrderSize[]
  colorPalette: readonly CustomOrderColorPalette[]
  flowerPreference: readonly CustomOrderFlowerPreference[]
  budget: readonly CustomOrderBudgetRange[]
  status: readonly CustomOrderStatus[]
  ribbonPreset: readonly CustomOrderRibbonPreset[]
}): Promise<CustomOrderLabels> {
  const [
    form,
    occasion,
    container,
    size,
    colorPalette,
    flowerPreference,
    budget,
    status,
    preview,
    ribbonPreset,
  ] = await Promise.all([
    serverLabels('customOrder.form', CUSTOM_ORDER_FORM_KEYS),
    serverLabels('customOrder.occasion', keys.occasion),
    serverLabels('customOrder.container', keys.container),
    serverLabels('customOrder.size', keys.size),
    serverLabels('customOrder.colorPalette', keys.colorPalette),
    serverLabels('customOrder.flowerPreference', keys.flowerPreference),
    serverLabels('customOrder.budget', keys.budget),
    serverLabels('customOrder.status', keys.status),
    serverLabels('customOrder.preview', CUSTOM_ORDER_PREVIEW_KEYS),
    serverLabels('customOrder.ribbonPreset', keys.ribbonPreset),
  ])
  return {
    form,
    occasion,
    container,
    size,
    colorPalette,
    flowerPreference,
    budget,
    status,
    preview,
    ribbonPreset,
  }
}

/**
 * Textos do header da vitrine.
 *
 * Cada idioma vem nas DUAS formas. A curta (`PT`) é a que aparece no botão,
 * onde o seletor divide a barra com a busca e o carrinho e "Português
 * (Brasil)" empurraria a navegação para fora da tela no celular; a longa é o
 * que a lista aberta mostra, porque `ES` sozinho não diz "espanhol" para quem
 * não fala espanhol — que é justamente quem precisa procurar o próprio idioma.
 */
export async function siteHeaderLabels(
  locales: readonly Locale[],
): Promise<SiteHeaderLabels> {
  const [nav, text, short, full] = await Promise.all([
    serverLabels('storefront.nav', HEADER_NAV_KEYS),
    serverLabels('storefront.header', HEADER_TEXT_KEYS),
    serverLabels('locales.short', locales),
    serverLabels('locales', locales),
  ])
  const localeNames = Object.fromEntries(
    locales.map((code) => [code, { short: short[code], full: full[code] }]),
  )
  return { nav, ...text, localeNames }
}

/**
 * Textos do rodapé da vitrine.
 *
 * O aviso de copyright chega FORMATADO: ano e nome da loja só existem em
 * runtime, e mandar os dois ao cliente para montar a frase lá devolveria a
 * ordem das palavras ao código — que é exatamente o que o catálogo tira dele.
 */
export async function siteFooterLabels(
  storeName: string,
): Promise<SiteFooterLabels> {
  const [text, t] = await Promise.all([
    serverLabels('storefront.footer', FOOTER_KEYS),
    getTranslations('storefront.footer'),
  ])
  return {
    ...text,
    copyright: (t as unknown as (key: string, params: object) => string)(
      'copyright',
      { year: new Date().getFullYear(), store: storeName },
    ),
  }
}

/** Rótulo do banner de cookies — ele é client e não resolve o próprio texto. */
export async function cookieNotice(): Promise<string> {
  const t = await getTranslations('storefront.cookies')
  return t('notice')
}

/**
 * Rótulo de categoria de produto → identificador, em TODOS os idiomas.
 *
 * Serve à importação de CSV. A exportação passou a escrever o identificador
 * (`cartoes`), mas os arquivos já exportados trazem o rótulo TRADUZIDO no
 * idioma de quem exportou — um catálogo exportado com o painel em inglês diz
 * `Cards`, e nenhum painel em português reconheceria isso. A importação roda
 * no cliente e tem só o catálogo do idioma atual, então a tabela dos três
 * idiomas é resolvida aqui e desce como prop: são 15 strings curtas, sem
 * runtime ICU no cliente — o mesmo desenho do resto deste módulo.
 *
 * As chaves vêm normalizadas (`normalizeHeader`) porque a comparação precisa
 * ignorar acento e caixa: `Cartões`, `cartoes` e `CARTÕES` são a mesma coisa.
 */
export async function productCategoryAliases(): Promise<
  Record<string, ProductCategory>
> {
  const aliases: Record<string, ProductCategory> = {}

  for (const locale of SUPPORTED_LOCALES) {
    const t = await getTranslations({ locale, namespace: 'products.categories' })
    for (const category of PRODUCT_CATEGORIES) {
      aliases[normalizeHeader(t(category))] = category
    }
  }
  return aliases
}
