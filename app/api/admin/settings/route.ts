import { NextResponse } from 'next/server'
import { settingsRepository } from '@/lib/repositories'
import { requireAdminSession } from '@/lib/services/auth.service'
import { ApiError } from '@/lib/api/client'
import type { HomeSection, StoreTheme } from '@/types/settings'
import { HOME_SECTION_KEYS } from '@/types/settings'

export async function GET() {
  const session = await requireAdminSession()
  if (!session) {
    return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 })
  }
  const settings = await settingsRepository.getAdmin()
  return NextResponse.json({ settings })
}

const THEME_KEYS: (keyof StoreTheme)[] = [
  'primaryColor',
  'accentColor',
  'backgroundColor',
  'logoUrl',
  'tagline',
  'heroTitle',
  'heroSubtitle',
  'heroImage',
  'instagramUrl',
  'facebookUrl',
]

/** Mantém apenas campos string conhecidos — a validação profunda é da API. */
function sanitizeTheme(input: unknown): Partial<StoreTheme> | undefined {
  if (typeof input !== 'object' || input === null) return undefined
  const raw = input as Record<string, unknown>
  const theme: Partial<StoreTheme> = {}
  for (const key of THEME_KEYS) {
    if (typeof raw[key] === 'string') theme[key] = raw[key] as string
  }
  return Object.keys(theme).length > 0 ? theme : undefined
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

export async function PUT(request: Request) {
  const session = await requireAdminSession()
  if (!session) {
    return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Corpo inválido.' }, { status: 400 })
  }

  const {
    giftCardPrice,
    deliveryFee,
    alertEmails,
    paymentGateway,
    mercadoPagoAccessToken,
    whatsappNumber,
    deliveryTimeCutoffHour,
    theme,
    homeSections,
  } = body as Record<string, unknown>

  const patch: Parameters<typeof settingsRepository.update>[0] = {}
  if (typeof giftCardPrice === 'number' && Number.isInteger(giftCardPrice) && giftCardPrice >= 0) {
    patch.giftCardPrice = giftCardPrice
  }
  if (typeof deliveryFee === 'number' && Number.isInteger(deliveryFee) && deliveryFee >= 0) {
    patch.deliveryFee = deliveryFee
  }
  if (typeof alertEmails === 'string') patch.alertEmails = alertEmails
  if (paymentGateway === 'none' || paymentGateway === 'mercadopago') patch.paymentGateway = paymentGateway
  if (typeof mercadoPagoAccessToken === 'string') patch.mercadoPagoAccessToken = mercadoPagoAccessToken
  if (typeof whatsappNumber === 'string') patch.whatsappNumber = whatsappNumber
  if (typeof deliveryTimeCutoffHour === 'number' && deliveryTimeCutoffHour >= 0 && deliveryTimeCutoffHour <= 23) {
    patch.deliveryTimeCutoffHour = deliveryTimeCutoffHour
  }

  const sanitizedTheme = sanitizeTheme(theme)
  if (sanitizedTheme) patch.theme = sanitizedTheme as StoreTheme
  const sanitizedSections = sanitizeHomeSections(homeSections)
  if (sanitizedSections) patch.homeSections = sanitizedSections

  if (Object.keys(patch).length === 0) {
    return NextResponse.json({ error: 'Nenhum campo válido para atualizar.' }, { status: 422 })
  }

  try {
    const settings = await settingsRepository.update(patch)
    return NextResponse.json({ settings })
  } catch (err) {
    if (err instanceof ApiError) {
      return NextResponse.json({ error: err.message }, { status: err.status })
    }
    throw err
  }
}
