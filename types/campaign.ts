import type { Product } from './product'

export const CAMPAIGN_STATES = ['draft', 'scheduled', 'active', 'ended'] as const
export type CampaignState = (typeof CAMPAIGN_STATES)[number]

export const CAMPAIGN_STATE_LABELS: Record<CampaignState, string> = {
  draft: 'Rascunho',
  scheduled: 'Agendada',
  active: 'No ar',
  ended: 'Encerrada',
}

/**
 * Desenho do banner da campanha. `padrao` é o de sempre (e o que toda campanha
 * anterior usa); `em_flor` é o hero com buquê recortado, gradiente da cor e
 * pétalas. Os valores são os mesmos aceitos pela API.
 */
export const CAMPAIGN_LAYOUTS = [
  'padrao',
  'em_flor',
  'flor_centro',
  'flor_cheia',
  'flor_editorial',
  'flor_slides',
] as const
export type CampaignLayout = (typeof CAMPAIGN_LAYOUTS)[number]

/** Campanha sazonal que veste a vitrine (Dia das Mães, Namorados…). */
export interface Campaign {
  id: string
  name: string
  slug: string
  published: boolean
  startsAt: string
  endsAt: string
  heroTitle: string
  heroSubtitle: string
  heroImage: string
  ctaLabel: string
  ctaHref: string
  accentColor: string
  announcementText: string
  showCountdown: boolean
  collectionTitle: string
  productIds: string[]
  /** Ausente em respostas antigas da API = `padrao`. */
  layout?: CampaignLayout
  /** Derivados no servidor. */
  state: CampaignState
  isActiveNow: boolean
  createdAt?: string
  updatedAt?: string
}

/** Resposta pública: a campanha que está no ar (ou nula) + produtos curados. */
export interface ActiveCampaign {
  campaign: Campaign | null
  products: Product[]
}

/** Textos da campanha gerados pela IA a partir do nome/tema. */
export interface CampaignCopy {
  heroTitle: string
  heroSubtitle: string
  ctaLabel: string
  announcementText: string
  collectionTitle: string
}

/** Campos que o lojista envia ao criar/editar (o resto é derivado). */
export type CampaignInput = Partial<
  Pick<
    Campaign,
    | 'name'
    | 'slug'
    | 'published'
    | 'startsAt'
    | 'endsAt'
    | 'heroTitle'
    | 'heroSubtitle'
    | 'heroImage'
    | 'ctaLabel'
    | 'ctaHref'
    | 'accentColor'
    | 'announcementText'
    | 'showCountdown'
    | 'collectionTitle'
    | 'productIds'
    | 'layout'
  >
>

/**
 * Presets de datas comemorativas — pré-preenchem copy, paleta e faixa ao criar
 * uma campanha. Só sugestões: o lojista ajusta tudo depois.
 */
export interface CampaignTemplate {
  key: string
  label: string
  accentColor: string
  heroTitle: string
  heroSubtitle: string
  ctaLabel: string
  announcementText: string
  collectionTitle: string
}

export const CAMPAIGN_TEMPLATES: CampaignTemplate[] = [
  {
    key: 'maes',
    label: 'Dia das Mães',
    accentColor: '#c67b6a',
    heroTitle: 'Para a mãe que floresce o mundo',
    heroSubtitle: 'Buquês e arranjos especiais para celebrar quem cuida de tudo com amor.',
    ctaLabel: 'Ver presentes de Dia das Mães',
    announcementText: 'Dia das Mães chegando 🌷 encomende com antecedência e garanta a entrega.',
    collectionTitle: 'Presentes para o Dia das Mães',
  },
  {
    key: 'namorados',
    label: 'Dia dos Namorados',
    accentColor: '#a3235f',
    heroTitle: 'O amor pede flores',
    heroSubtitle: 'Arranjos apaixonados para surpreender quem faz o seu coração bater mais forte.',
    ctaLabel: 'Ver presentes românticos',
    announcementText: 'Dia dos Namorados: peça já e entregamos no dia certo 💌',
    collectionTitle: 'Presentes para o Dia dos Namorados',
  },
  {
    key: 'mulheres',
    label: 'Dia da Mulher',
    accentColor: '#8a3a4a',
    heroTitle: 'Flores para toda mulher',
    heroSubtitle: 'Celebre as mulheres da sua vida com arranjos cheios de força e delicadeza.',
    ctaLabel: 'Ver a coleção do Dia da Mulher',
    announcementText: 'Dia da Mulher 🌸 flores para homenagear quem você admira.',
    collectionTitle: 'Coleção Dia da Mulher',
  },
  {
    key: 'natal',
    label: 'Natal',
    accentColor: '#3f4a34',
    heroTitle: 'O Natal fica mais bonito com flores',
    heroSubtitle: 'Arranjos e presentes natalinos para enfeitar a casa e o coração de quem você ama.',
    ctaLabel: 'Ver a coleção de Natal',
    announcementText: 'Natal 🎄 encomendas com entrega garantida até a véspera.',
    collectionTitle: 'Coleção de Natal',
  },
]
