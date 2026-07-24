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
/**
 * `headingWeight` existe porque nem toda família tem a face 300. Aplicar 300
 * numa fonte que não a possui faz o navegador SINTETIZAR o peso — e a síntese
 * reposiciona diacríticos, quebrando acentos ("Buquês" saía com o circunflexo
 * deslocado). Cada par declara o peso mais leve que a família realmente tem.
 */
export const FONT_PRESET_VARS: Record<
  FontPreset,
  { heading: string; body: string; headingWeight: number }
> = {
  // Par editorial padrão do sistema: display serifado leve + grotesca neutra.
  romantico: {
    heading: 'var(--font-garamond)',
    body: 'var(--font-inter)',
    // 400 e não 300: a Cormorant desenha diacríticos muito finos e altos, e no
    // corpo de display eles descolam da letra. Em português — denso em ê, ã, ç
    // — isso lê como fonte quebrada. 400 continua leve e resolve os acentos.
    headingWeight: 400,
  },
  elegante: {
    heading: 'var(--font-playfair)',
    body: 'var(--font-inter)',
    headingWeight: 400, // Playfair Display não tem 300
  },
  moderno: {
    heading: 'var(--font-montserrat)',
    body: 'var(--font-nunito)',
    headingWeight: 300, // grotesca: diacríticos sólidos mesmo no peso leve
  },
  classico: {
    heading: 'var(--font-lora)',
    body: 'var(--font-source-sans)',
    headingWeight: 400, // Lora não tem 300
  },
}

/** Estilo dos cantos dos cards/botões. */
export const CORNER_STYLES = ['romantico', 'suave', 'reto'] as const
export type CornerStyle = (typeof CORNER_STYLES)[number]

export const CORNER_STYLE_LABELS: Record<CornerStyle, string> = {
  romantico: 'Arredondado',
  suave: 'Suave',
  reto: 'Reto (editorial)',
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

/**
 * Ordem PADRÃO das seções da home. Chaves novas podem ser acrescentadas ao fim
 * desta lista sem migração: `mergeHomeSections` completa a configuração já
 * salva de cada loja com o que estiver faltando (ver abaixo).
 */
export const HOME_SECTION_KEYS = [
  'hero',
  'dailyPick',
  'manifesto',
  'collections',
  'stats',
  'featured',
  'process',
  'stories',
  'events',
  'testimonials',
  'cta',
] as const
export type HomeSectionKey = (typeof HOME_SECTION_KEYS)[number]

export const HOME_SECTION_LABELS: Record<HomeSectionKey, string> = {
  hero: 'Banner principal',
  dailyPick: 'Arranjo do dia',
  manifesto: 'Frase de marca',
  collections: 'Coleções',
  stats: 'Números da loja',
  featured: 'Produtos em destaque',
  process: 'Como fazemos',
  stories: 'Stories',
  events: 'Eventos e workshops',
  testimonials: 'Depoimentos',
  cta: 'Chamada final',
}

/**
 * Reconcilia a configuração salva pela loja com a lista atual de seções:
 * preserva ordem e visibilidade do que já existe, descarta chaves removidas do
 * produto e acrescenta (habilitadas, na posição padrão) as que surgiram depois.
 *
 * Sem isto, lançar uma seção nova ou zeraria a personalização de todas as lojas
 * ou deixaria a seção invisível para sempre em quem já tinha salvo a ordem.
 */
export function mergeHomeSections(saved?: HomeSection[]): HomeSection[] {
  if (!saved?.length) {
    return HOME_SECTION_KEYS.map((key) => ({ key, enabled: true }))
  }

  const known = new Set<string>(HOME_SECTION_KEYS)
  const kept = saved.filter((s) => known.has(s.key))
  const present = new Set(kept.map((s) => s.key))

  const merged = [...kept]
  // Insere cada chave nova na posição que ela ocupa na ordem padrão.
  HOME_SECTION_KEYS.forEach((key, defaultIndex) => {
    if (present.has(key)) return
    const insertAt = Math.min(defaultIndex, merged.length)
    merged.splice(insertAt, 0, { key, enabled: true })
  })
  return merged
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
  mercadoPagoOfflineFallbackEnabled?: boolean
  /** Chave Pix DA LOJA — vazia = loja ainda não configurou o recebimento. */
  pixKey?: string
  pixReceiverName?: string
  pixCity?: string
  whatsappNumber?: string
  deliveryTimeCutoffHour?: number
  /** Produto destacado como "arranjo do dia" (vazio = seção oculta). */
  dailyPickProductId?: string
  theme?: StoreTheme
  homeSections?: HomeSection[]
}

/** Indica a credencial configurada sem transportar o segredo ao navegador. */
export interface AdminAppSettings extends AppSettings {
  mercadoPagoAccessTokenConfigured?: boolean
  /** Somente em payload de escrita; nunca é devolvido pela API. */
  mercadoPagoAccessToken?: string
}
