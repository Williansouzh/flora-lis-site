import { revalidateTag } from 'next/cache'
import { settingsRepository } from '@/lib/repositories'
import { ApiError } from '@/lib/api/client'
import { getTenantHost, storeTag } from '@/lib/api/public-cache'
import { readJson, withAdminSession } from '@/lib/api/route-helpers'
import type { HomeSection, SavedTheme, StoreTheme, ThemeStyle } from '@/types/settings'
import { HOME_SECTION_KEYS, THEME_STYLE_KEYS } from '@/types/settings'
import { ORDER_FIELD_KEYS, type OrderFieldConfig } from '@/types/order-fields'
import { sanitizeGiftCardTemplates } from '@/types/gift-card'
import {
  MESSAGE_TEMPLATE_KEYS,
  type MessageTemplate,
} from '@/types/message-templates'

export const GET = withAdminSession(async () => ({
  settings: await settingsRepository.getAdmin(),
}))

const THEME_KEYS: (keyof StoreTheme)[] = [
  'primaryColor',
  'accentColor',
  'backgroundColor',
  'logoUrl',
  'headerBrand',
  'tagline',
  'heroTitle',
  'heroSubtitle',
  'heroImage',
  'heroEyebrow',
  'heroCtaLabel',
  'heroCtaHref',
  'heroSecondaryCta',
  'heroSecondaryCtaLabel',
  'heroSecondaryCtaHref',
  'heroAlign',
  'heroVerticalAlign',
  'heroHeight',
  'heroOverlay',
  'heroFontPreset',
  'heroTitleAccent',
  'instagramUrl',
  'facebookUrl',
  'fontPreset',
  'cornerStyle',
  'heroStyle',
  'announcementText',
  'faviconUrl',
  'footerHours',
  'footerAddress',
  'announcementBg',
  'manifestoText',
  'ctaTitle',
  'ctaSubtitle',
  'productGridColumns',
  'headerLogoPosition',
  'headerStyle',
  'productCardStyle',
  'contentDensity',
  'productImageRatio',
  'stickyHeader',
  'cardHover',
  'storiesLayout',
  'collectionsLayout',
  'brandTone',
  'motion',
  'loaderStyle',
  'loaderColor',
  'loaderColorCustom',
  'loaderText',
  'loaderTextEnabled',
  'loaderSpeed',
  'skeletonEnabled',
  'skeletonTint',
  'skeletonColorCustom',
  'buttonLoaderStyle',
  'pageLoaderEnabled',
]

const THEME_IMAGE_LIST_KEYS = ['collectionImages', 'storyImages'] as const

/** Mantém apenas campos string conhecidos — a validação profunda (incluindo
 * enums como fontPreset/cornerStyle) é do DTO da API. */
function sanitizeTheme(input: unknown): Partial<StoreTheme> | undefined {
  if (typeof input !== 'object' || input === null) return undefined
  const raw = input as Record<string, unknown>
  const theme: Record<string, unknown> = {}
  for (const key of THEME_KEYS) {
    if (typeof raw[key] === 'string') theme[key] = raw[key] as string
  }
  for (const key of THEME_IMAGE_LIST_KEYS) {
    if (Array.isArray(raw[key]) && raw[key].every((value) => typeof value === 'string')) {
      theme[key] = raw[key]
    }
  }
  return Object.keys(theme).length > 0 ? (theme as Partial<StoreTheme>) : undefined
}

/** Mantém id/name/style (só os campos de estilo conhecidos, como strings). */
function sanitizeSavedThemes(input: unknown): SavedTheme[] | undefined {
  if (!Array.isArray(input)) return undefined
  const themes: SavedTheme[] = []
  for (const item of input) {
    const raw = item as Record<string, unknown>
    if (typeof raw?.id !== 'string' || typeof raw?.name !== 'string') return undefined
    const rawStyle = (raw.style ?? {}) as Record<string, unknown>
    const style = {} as Record<string, string>
    for (const key of THEME_STYLE_KEYS) {
      if (typeof rawStyle[key] === 'string') style[key] = rawStyle[key] as string
    }
    themes.push({ id: raw.id, name: raw.name, style: style as unknown as ThemeStyle })
  }
  return themes
}

/** Mantém só chaves conhecidas de campo extra, com os dois flags booleanos. */
function sanitizeOrderFields(input: unknown): OrderFieldConfig[] | undefined {
  if (!Array.isArray(input)) return undefined
  const fields: OrderFieldConfig[] = []
  for (const item of input) {
    const raw = item as Record<string, unknown>
    const key = ORDER_FIELD_KEYS.find((candidate) => candidate === raw?.key)
    if (!key) return undefined
    fields.push({
      key,
      enabled: raw.enabled === true,
      required: raw.required === true,
    })
  }
  return fields
}

/**
 * Mantém só templates de chave conhecida. Corpo vazio é VÁLIDO: é como a loja
 * volta ao texto padrão do tom (ver `resolveMessageBody`).
 */
function sanitizeMessageTemplates(input: unknown): MessageTemplate[] | undefined {
  if (!Array.isArray(input)) return undefined
  const templates: MessageTemplate[] = []
  for (const item of input) {
    const raw = item as Record<string, unknown>
    const key = MESSAGE_TEMPLATE_KEYS.find((candidate) => candidate === raw?.key)
    if (!key || typeof raw.body !== 'string') return undefined
    templates.push({ key, body: raw.body })
  }
  return templates
}

function sanitizeHomeSections(input: unknown): HomeSection[] | undefined {
  if (!Array.isArray(input)) return undefined
  const sections: HomeSection[] = []
  for (const item of input) {
    const raw = item as Record<string, unknown>
    const key = HOME_SECTION_KEYS.find((k) => k === raw?.key)
    if (!key || typeof raw.enabled !== 'boolean') return undefined
    sections.push({ key, enabled: raw.enabled })
  }
  return sections
}

export const PUT = withAdminSession(async ({ request }) => {
  const {
    giftCardPrice,
    giftCardTemplates,
    deliveryFee,
    alertEmails,
    paymentGateway,
    mercadoPagoOfflineFallbackEnabled,
    mercadoPagoAccessToken,
    pixKey,
    pixReceiverName,
    pixCity,
    whatsappNumber,
    deliveryTimeCutoffHour,
    bouquetApprovalEnabled,
    bouquetApprovalWindowMinutes,
    bouquetApprovalOnTimeout,
    dailyPickProductId,
    theme,
    homeSections,
    savedThemes,
    orderFields,
    messageTemplates,
  } = (await readJson(request)) as Record<string, unknown>

  const patch: Parameters<typeof settingsRepository.update>[0] = {}
  if (typeof pixKey === 'string') patch.pixKey = pixKey
  if (typeof pixReceiverName === 'string') patch.pixReceiverName = pixReceiverName
  if (typeof pixCity === 'string') patch.pixCity = pixCity
  if (typeof giftCardPrice === 'number' && Number.isInteger(giftCardPrice) && giftCardPrice >= 0) {
    patch.giftCardPrice = giftCardPrice
  }
  // Lista inteira, como `homeSections`: [] é como a loja apaga o último modelo.
  if (giftCardTemplates !== undefined) {
    const sanitized = sanitizeGiftCardTemplates(giftCardTemplates)
    if (!sanitized) {
      throw new ApiError(422, 'VALIDATION_FAILED', 'Modelos de cartão inválidos. Revise as fotos e a área do texto.')
    }
    patch.giftCardTemplates = sanitized
  }
  if (typeof deliveryFee === 'number' && Number.isInteger(deliveryFee) && deliveryFee >= 0) {
    patch.deliveryFee = deliveryFee
  }
  if (typeof alertEmails === 'string') patch.alertEmails = alertEmails
  if (paymentGateway === 'none' || paymentGateway === 'mercadopago') patch.paymentGateway = paymentGateway
  if (typeof mercadoPagoOfflineFallbackEnabled === 'boolean') {
    patch.mercadoPagoOfflineFallbackEnabled =
      mercadoPagoOfflineFallbackEnabled
  }
  if (typeof mercadoPagoAccessToken === 'string') patch.mercadoPagoAccessToken = mercadoPagoAccessToken
  if (typeof whatsappNumber === 'string') patch.whatsappNumber = whatsappNumber
  if (typeof deliveryTimeCutoffHour === 'number' && deliveryTimeCutoffHour >= 0 && deliveryTimeCutoffHour <= 23) {
    patch.deliveryTimeCutoffHour = deliveryTimeCutoffHour
  }

  if (typeof bouquetApprovalEnabled === 'boolean') {
    patch.bouquetApprovalEnabled = bouquetApprovalEnabled
  }
  if (
    typeof bouquetApprovalWindowMinutes === 'number' &&
    Number.isInteger(bouquetApprovalWindowMinutes) &&
    bouquetApprovalWindowMinutes >= 1 &&
    bouquetApprovalWindowMinutes <= 240
  ) {
    patch.bouquetApprovalWindowMinutes = bouquetApprovalWindowMinutes
  }
  if (bouquetApprovalOnTimeout === 'ship' || bouquetApprovalOnTimeout === 'hold') {
    patch.bouquetApprovalOnTimeout = bouquetApprovalOnTimeout
  }

  // String vazia é válida: é como o lojista REMOVE o arranjo do dia.
  if (typeof dailyPickProductId === 'string') {
    patch.dailyPickProductId = dailyPickProductId
  }

  const sanitizedTheme = sanitizeTheme(theme)
  if (sanitizedTheme) patch.theme = sanitizedTheme as StoreTheme
  const sanitizedSections = sanitizeHomeSections(homeSections)
  if (sanitizedSections) patch.homeSections = sanitizedSections
  // `savedThemes` pode chegar como [] (remover o último) — trata undefined à parte.
  if (savedThemes !== undefined) {
    const sanitized = sanitizeSavedThemes(savedThemes)
    if (sanitized) patch.savedThemes = sanitized
  }
  const sanitizedOrderFields = sanitizeOrderFields(orderFields)
  if (sanitizedOrderFields) patch.orderFields = sanitizedOrderFields
  const sanitizedTemplates = sanitizeMessageTemplates(messageTemplates)
  if (sanitizedTemplates) patch.messageTemplates = sanitizedTemplates

  if (Object.keys(patch).length === 0) {
    throw new ApiError(422, 'VALIDATION_FAILED', 'Nenhum campo válido para atualizar.')
  }

  const settings = await settingsRepository.update(patch)
  // Propaga a mudança de aparência para a vitrine imediatamente (o TTL do
  // cache é só a rede de segurança).
  revalidateTag(storeTag(await getTenantHost()), 'max')
  return { settings }
})
