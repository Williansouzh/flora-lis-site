/**
 * Temas por nicho — a galeria de segmento.
 *
 * Cada tema é um ARQUIVO JSON com a configuração completa (estilo + tom da
 * marca + textos + seções da home + campos extras de pedido). Ficam em JSON, e
 * não em TypeScript, por dois motivos: um tema novo entra sem tocar em código
 * (o índice abaixo é a única linha a mudar), e o mesmo arquivo pode ser
 * exportado/importado entre lojas no futuro.
 *
 * Em troca, o JSON não carrega os tipos literais do `StoreTheme` — daí o
 * `parseNicheTheme`, que valida contra as listas canônicas e FALHA NO BOOT se
 * um tema tiver um valor inválido. Um tema quebrado precisa derrubar o build,
 * não vestir a loja de um jeito silenciosamente errado.
 */
import { BRAND_TONES, MOTION_LEVELS, type BrandTone } from '@/types/brand-tone'
import {
  LOADER_SPEEDS,
  LOADER_STYLES,
  LOADER_TOGGLES,
} from '@/types/loading'
import {
  ORDER_FIELD_KEYS,
  type OrderFieldConfig,
  type OrderFieldKey,
} from '@/types/order-fields'
import {
  CARD_HOVERS,
  COLLECTIONS_LAYOUTS,
  CONTENT_DENSITIES,
  CORNER_STYLES,
  FONT_PRESETS,
  HEADER_LOGO_POSITIONS,
  HEADER_STYLES,
  HERO_ALIGNS,
  HERO_FONT_PRESETS,
  HERO_HEIGHTS,
  HERO_OVERLAYS,
  HERO_STYLES,
  HERO_TITLE_ACCENTS,
  HERO_VERTICAL_ALIGNS,
  HOME_SECTION_KEYS,
  LAYOUT_DEFAULTS,
  PRODUCT_CARD_STYLES,
  PRODUCT_GRID_COLUMNS,
  PRODUCT_IMAGE_RATIOS,
  STICKY_HEADER_MODES,
  STORIES_LAYOUTS,
  type HomeSection,
  type HomeSectionKey,
  type StoreTheme,
  type ThemeStyle,
} from '@/types/settings'
import cartaDeAmor from './carta-de-amor.json'
import serenidade from './serenidade.json'

export interface NicheThemeDefinition {
  id: string
  label: string
  /** Segmento de floricultura que o tema atende (rótulo da galeria). */
  segment: string
  description: string
  brandTone: BrandTone
  heroImage: string
  style: ThemeStyle
  content: Pick<
    StoreTheme,
    | 'heroTitle'
    | 'heroSubtitle'
    | 'tagline'
    | 'manifestoText'
    | 'ctaTitle'
    | 'ctaSubtitle'
    | 'announcementText'
  >
  homeSections: HomeSectionKey[]
  orderFields: { key: OrderFieldKey; required: boolean }[]
  /** Comportamento de carregamento que combina com o segmento. */
  loading: Pick<
    StoreTheme,
    | 'loaderStyle'
    | 'loaderSpeed'
    | 'loaderText'
    | 'pageLoaderEnabled'
    | 'skeletonEnabled'
  >
}

/** Lê um campo enum do JSON, explodindo com o caminho exato quando inválido. */
function pick<T extends string>(
  allowed: readonly T[],
  value: unknown,
  path: string,
): T {
  const found = allowed.find((option) => option === value)
  if (!found) {
    throw new Error(
      `Tema por nicho inválido em "${path}": ${JSON.stringify(value)} não está em [${allowed.join(', ')}].`,
    )
  }
  return found
}

/**
 * Como `pick`, mas para campo OPCIONAL do JSON: ausente cai no default da
 * plataforma. É o que permite acrescentar uma alavanca nova sem reescrever os
 * temas por nicho já publicados — um tema que não opina sobre o alinhamento do
 * banner herda o padrão. Valor PRESENTE e inválido continua explodindo.
 */
function pickOr<T extends string>(
  allowed: readonly T[],
  value: unknown,
  path: string,
  fallback: T,
): T {
  if (value === undefined || value === null || value === '') return fallback
  return pick(allowed, value, path)
}

function str(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function parseNicheTheme(raw: unknown): NicheThemeDefinition {
  const theme = raw as Record<string, never>
  const id = str(theme.id)
  const style = (theme.style ?? {}) as Record<string, unknown>
  const content = (theme.content ?? {}) as Record<string, unknown>
  const at = (field: string) => `${id}.${field}`

  return {
    id,
    label: str(theme.label),
    segment: str(theme.segment),
    description: str(theme.description),
    brandTone: pick(BRAND_TONES, theme.brandTone, at('brandTone')),
    heroImage: str(theme.heroImage),
    style: {
      primaryColor: str(style.primaryColor),
      accentColor: str(style.accentColor),
      backgroundColor: str(style.backgroundColor),
      announcementBg: str(style.announcementBg),
      fontPreset: pick(FONT_PRESETS, style.fontPreset, at('style.fontPreset')),
      cornerStyle: pick(CORNER_STYLES, style.cornerStyle, at('style.cornerStyle')),
      heroStyle: pick(HERO_STYLES, style.heroStyle, at('style.heroStyle')),
      heroAlign: pickOr(
        HERO_ALIGNS, style.heroAlign, at('style.heroAlign'), LAYOUT_DEFAULTS.heroAlign,
      ),
      heroVerticalAlign: pickOr(
        HERO_VERTICAL_ALIGNS, style.heroVerticalAlign,
        at('style.heroVerticalAlign'), LAYOUT_DEFAULTS.heroVerticalAlign,
      ),
      heroHeight: pickOr(
        HERO_HEIGHTS, style.heroHeight, at('style.heroHeight'), LAYOUT_DEFAULTS.heroHeight,
      ),
      heroOverlay: pickOr(
        HERO_OVERLAYS, style.heroOverlay, at('style.heroOverlay'), LAYOUT_DEFAULTS.heroOverlay,
      ),
      heroFontPreset: pickOr(
        HERO_FONT_PRESETS, style.heroFontPreset,
        at('style.heroFontPreset'), LAYOUT_DEFAULTS.heroFontPreset,
      ),
      heroTitleAccent: pickOr(
        HERO_TITLE_ACCENTS, style.heroTitleAccent,
        at('style.heroTitleAccent'), LAYOUT_DEFAULTS.heroTitleAccent,
      ),
      productGridColumns: pick(
        PRODUCT_GRID_COLUMNS,
        style.productGridColumns,
        at('style.productGridColumns'),
      ),
      headerLogoPosition: pick(
        HEADER_LOGO_POSITIONS,
        style.headerLogoPosition,
        at('style.headerLogoPosition'),
      ),
      headerStyle: pick(HEADER_STYLES, style.headerStyle, at('style.headerStyle')),
      productCardStyle: pick(
        PRODUCT_CARD_STYLES,
        style.productCardStyle,
        at('style.productCardStyle'),
      ),
      contentDensity: pick(
        CONTENT_DENSITIES,
        style.contentDensity,
        at('style.contentDensity'),
      ),
      productImageRatio: pick(
        PRODUCT_IMAGE_RATIOS,
        style.productImageRatio,
        at('style.productImageRatio'),
      ),
      stickyHeader: pick(
        STICKY_HEADER_MODES,
        style.stickyHeader,
        at('style.stickyHeader'),
      ),
      cardHover: pick(CARD_HOVERS, style.cardHover, at('style.cardHover')),
      storiesLayout: pick(
        STORIES_LAYOUTS,
        style.storiesLayout,
        at('style.storiesLayout'),
      ),
      collectionsLayout: pick(
        COLLECTIONS_LAYOUTS,
        style.collectionsLayout,
        at('style.collectionsLayout'),
      ),
      motion: pick(MOTION_LEVELS, style.motion, at('style.motion')),
    },
    content: {
      heroTitle: str(content.heroTitle),
      heroSubtitle: str(content.heroSubtitle),
      tagline: str(content.tagline),
      manifestoText: str(content.manifestoText),
      ctaTitle: str(content.ctaTitle),
      ctaSubtitle: str(content.ctaSubtitle),
      announcementText: str(content.announcementText),
    },
    homeSections: (theme.homeSections as unknown[] | undefined ?? []).map(
      (key, index) => pick(HOME_SECTION_KEYS, key, at(`homeSections[${index}]`)),
    ),
    loading: (() => {
      const loading = (theme.loading ?? {}) as Record<string, unknown>
      return {
        loaderStyle: pick(LOADER_STYLES, loading.loaderStyle, at('loading.loaderStyle')),
        loaderSpeed: pick(LOADER_SPEEDS, loading.loaderSpeed, at('loading.loaderSpeed')),
        loaderText: str(loading.loaderText),
        pageLoaderEnabled: pick(
          LOADER_TOGGLES,
          loading.pageLoaderEnabled,
          at('loading.pageLoaderEnabled'),
        ),
        skeletonEnabled: pick(
          LOADER_TOGGLES,
          loading.skeletonEnabled,
          at('loading.skeletonEnabled'),
        ),
      }
    })(),
    orderFields: (theme.orderFields as unknown[] | undefined ?? []).map(
      (entry, index) => {
        const field = (entry ?? {}) as Record<string, unknown>
        return {
          key: pick(ORDER_FIELD_KEYS, field.key, at(`orderFields[${index}].key`)),
          required: field.required === true,
        }
      },
    ),
  }
}

/** Índice dos temas por nicho. Tema novo: um JSON e uma linha aqui. */
export const NICHE_THEMES: NicheThemeDefinition[] = [
  serenidade,
  cartaDeAmor,
].map(parseNicheTheme)

export function nicheThemeById(id: string): NicheThemeDefinition | undefined {
  return NICHE_THEMES.find((theme) => theme.id === id)
}

/**
 * Patch de tema de um nicho: estilo + tom + textos + a foto embutida. Preserva
 * logo, favicon, redes e contato — a identidade própria da loja, exatamente
 * como faz `templateThemePatch`.
 */
export function nicheThemePatch(
  theme: NicheThemeDefinition,
): Partial<StoreTheme> {
  return {
    ...theme.style,
    ...theme.content,
    ...theme.loading,
    brandTone: theme.brandTone,
    heroImage: theme.heroImage,
  }
}

/** Seções da home do nicho: as listadas ligadas, na ordem; o resto desligado. */
export function nicheHomeSections(theme: NicheThemeDefinition): HomeSection[] {
  const enabled = new Set<string>(theme.homeSections)
  return [
    ...theme.homeSections.map((key) => ({ key, enabled: true })),
    ...HOME_SECTION_KEYS.filter((key) => !enabled.has(key)).map((key) => ({
      key,
      enabled: false,
    })),
  ]
}

/** Campos extras que o nicho liga (os demais permanecem desligados). */
export function nicheOrderFields(
  theme: NicheThemeDefinition,
): OrderFieldConfig[] {
  const byKey = new Map(theme.orderFields.map((field) => [field.key, field]))
  return ORDER_FIELD_KEYS.map((key) => ({
    key,
    enabled: byKey.has(key),
    required: byKey.get(key)?.required ?? false,
  }))
}
