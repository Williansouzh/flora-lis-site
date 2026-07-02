/**
 * Tipos e constantes de configuração da loja compartilhados entre servidor e
 * cliente. O repositório (`lib/repositories/settings.repository.api.ts`) é
 * server-only — client components importam daqui.
 */

export type PaymentGateway = 'none' | 'mercadopago'

/** Identidade visual da loja (SaaS multi-tenant). */
export interface StoreTheme {
  primaryColor: string
  accentColor: string
  backgroundColor: string
  logoUrl: string
  tagline: string
  heroTitle: string
  heroSubtitle: string
  heroImage: string
  instagramUrl: string
  facebookUrl: string
}

export const HOME_SECTION_KEYS = [
  'hero',
  'collections',
  'featured',
  'stories',
  'events',
  'testimonials',
] as const
export type HomeSectionKey = (typeof HOME_SECTION_KEYS)[number]

export const HOME_SECTION_LABELS: Record<HomeSectionKey, string> = {
  hero: 'Banner principal',
  collections: 'Coleções',
  featured: 'Produtos em destaque',
  stories: 'Stories',
  events: 'Eventos e workshops',
  testimonials: 'Depoimentos',
}

export interface HomeSection {
  key: HomeSectionKey
  enabled: boolean
}

export interface AppSettings {
  giftCardPrice: number
  deliveryFee?: number
  alertEmails?: string
  paymentGateway?: PaymentGateway
  whatsappNumber?: string
  deliveryTimeCutoffHour?: number
  theme?: StoreTheme
  homeSections?: HomeSection[]
}

/** Inclui o Access Token do MP — somente para uso admin no servidor. */
export interface AdminAppSettings extends AppSettings {
  mercadoPagoAccessToken?: string
}
