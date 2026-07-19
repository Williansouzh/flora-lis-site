/**
 * Tipos e constantes de configuração da loja compartilhados entre servidor e
 * cliente. O repositório (`lib/repositories/settings.repository.api.ts`) é
 * server-only — client components importam daqui.
 */

export type PaymentGateway = 'none' | 'mercadopago'

/** Pares de fontes curados (título + texto). */
export const FONT_PRESETS = ['romantico', 'elegante', 'moderno', 'classico'] as const
export type FontPreset = (typeof FONT_PRESETS)[number]

export const FONT_PRESET_LABELS: Record<FontPreset, string> = {
  romantico: 'Romântico',
  elegante: 'Elegante',
  moderno: 'Moderno',
  classico: 'Clássico',
}

/** Variáveis CSS de cada par (declaradas pelo next/font no layout raiz). */
export const FONT_PRESET_VARS: Record<FontPreset, { heading: string; body: string }> = {
  romantico: { heading: 'var(--font-cormorant)', body: 'var(--font-lato)' },
  elegante: { heading: 'var(--font-playfair)', body: 'var(--font-inter)' },
  moderno: { heading: 'var(--font-montserrat)', body: 'var(--font-nunito)' },
  classico: { heading: 'var(--font-lora)', body: 'var(--font-source-sans)' },
}

/** Estilo dos cantos dos cards/botões. */
export const CORNER_STYLES = ['romantico', 'suave', 'reto'] as const
export type CornerStyle = (typeof CORNER_STYLES)[number]

export const CORNER_STYLE_LABELS: Record<CornerStyle, string> = {
  romantico: 'Arredondado',
  suave: 'Suave',
  reto: 'Reto',
}

/** Valor de --radius de cada estilo de canto. */
export const CORNER_STYLE_RADIUS: Record<CornerStyle, string> = {
  romantico: '1rem',
  suave: '0.5rem',
  reto: '0.125rem',
}

/** Layout do banner principal. */
export const HERO_STYLES = ['padrao', 'imersivo'] as const
export type HeroStyle = (typeof HERO_STYLES)[number]

export const HERO_STYLE_LABELS: Record<HeroStyle, string> = {
  padrao: 'Padrão (texto + foto lado a lado)',
  imersivo: 'Imersivo (foto de fundo em tela cheia)',
}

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
  fontPreset: FontPreset
  cornerStyle: CornerStyle
  heroStyle: HeroStyle
  announcementText: string
  faviconUrl: string
  footerHours: string
  footerAddress: string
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
  /** Chave Pix DA LOJA — vazia = loja ainda não configurou o recebimento. */
  pixKey?: string
  pixReceiverName?: string
  pixCity?: string
  whatsappNumber?: string
  deliveryTimeCutoffHour?: number
  theme?: StoreTheme
  homeSections?: HomeSection[]
}

/** Inclui o Access Token do MP — somente para uso admin no servidor. */
export interface AdminAppSettings extends AppSettings {
  mercadoPagoAccessToken?: string
}
