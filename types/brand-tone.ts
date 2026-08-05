/**
 * Motor de presets de **Tom da marca** — a camada que veste a loja para um
 * SEGMENTO (romântica, funerária, corporativa, botânica, festiva) mexendo em
 * várias configurações de uma vez.
 *
 * O sistema de personalização tem TRÊS camadas, aplicadas nesta ordem e todas
 * pelo mesmo mecanismo (`patchTheme`), o que as torna intercambiáveis:
 *
 *   1. Template pronto  (`templateThemePatch`)  — veste a loja inteira
 *   2. Tom da marca     (`brandTonePatch`)      — reveste por segmento
 *   3. Ajuste manual    (campos do painel)      — a palavra final é da loja
 *
 * Cada camada emite um **patch parcial**, nunca um objeto completo: é o que
 * permite escolher um tom e continuar mexendo em tudo depois (preset como
 * ponto de partida, não prisão), e é o que permite acrescentar segmentos no
 * futuro sem tocar em nenhum consumidor — basta uma entrada nova aqui.
 */
import type { OrderFieldKey } from './order-fields'
import type { StoreTheme, ThemeStyle } from './settings'

/**
 * Intensidade das animações da vitrine. Existe como alavanca própria (e não
 * como consequência do tom) porque é a única configuração deste conjunto que
 * uma floricultura funerária NÃO pode errar: transição alegre numa página de
 * coroa de flores é o tipo de detalhe que custa o cliente.
 */
export const MOTION_LEVELS = ['full', 'subtle', 'off'] as const
export type MotionLevel = (typeof MOTION_LEVELS)[number]

export const MOTION_LEVEL_LABELS: Record<MotionLevel, string> = {
  full: 'Completas',
  subtle: 'Discretas',
  off: 'Desligadas',
}

export const MOTION_LEVEL_HINTS: Record<MotionLevel, string> = {
  full: 'Entradas, revelações ao rolar e efeitos nos cards.',
  subtle: 'Só o essencial, mais rápido e sem deslocamento.',
  off: 'Nenhuma animação — a página aparece pronta.',
}

export const BRAND_TONES = [
  'romantico',
  'sobrio',
  'corporativo',
  'botanico',
  'festivo',
] as const
export type BrandTone = (typeof BRAND_TONES)[number]

/**
 * Partes que o tom pode reescrever. O painel deixa a loja aceitar só algumas
 * — quem já ajustou as cores à mão adota o tom pelas animações e pelos textos
 * sem perder a paleta.
 */
export const BRAND_TONE_PARTS = [
  'colors',
  'typography',
  'motion',
  'layout',
  'texts',
] as const
export type BrandTonePart = (typeof BRAND_TONE_PARTS)[number]

export const BRAND_TONE_PART_LABELS: Record<BrandTonePart, string> = {
  colors: 'Cores',
  typography: 'Tipografia e cantos',
  motion: 'Animações',
  layout: 'Densidade e cards',
  texts: 'Textos da home',
}

export interface BrandToneDefinition {
  id: BrandTone
  label: string
  /** Uma linha sobre o segmento que este tom atende (mostrada no card). */
  description: string
  /** Segmentos de floricultura que costumam usar este tom. */
  segments: string
  colors: Pick<
    ThemeStyle,
    'primaryColor' | 'accentColor' | 'backgroundColor' | 'announcementBg'
  >
  typography: Pick<ThemeStyle, 'fontPreset' | 'cornerStyle'>
  motion: MotionLevel
  /**
   * Loader que combina com o tom. Viaja junto de `motion` (é movimento, e a
   * loja que aceita "Animações" do preset espera que a espera acompanhe).
   */
  loading: Pick<StoreTheme, 'loaderStyle' | 'loaderSpeed' | 'loaderText'>
  layout: Pick<
    ThemeStyle,
    'contentDensity' | 'productCardStyle' | 'cardHover' | 'heroStyle'
  >
  texts: Pick<
    StoreTheme,
    'manifestoText' | 'ctaTitle' | 'ctaSubtitle' | 'announcementText'
  >
  /**
   * Campos extras de pedido que o segmento normalmente precisa. É SUGESTÃO: o
   * painel mostra o botão "ativar sugeridos", nunca liga sozinho — ligar um
   * campo muda o formulário que o cliente final preenche.
   */
  suggestedFields: readonly OrderFieldKey[]
}

export const BRAND_TONE_DEFINITIONS: Record<BrandTone, BrandToneDefinition> = {
  romantico: {
    id: 'romantico',
    label: 'Romântico',
    description: 'Afetuoso e delicado, para quem vende emoção e surpresa.',
    segments: 'Presentes · Datas comemorativas · Casamentos',
    colors: {
      primaryColor: '#8a3a4a',
      accentColor: '#c9a227',
      backgroundColor: '#faf1ec',
      announcementBg: '',
    },
    typography: { fontPreset: 'elegante', cornerStyle: 'romantico' },
    motion: 'full',
    loading: { loaderStyle: 'floral', loaderSpeed: 'slow', loaderText: 'Preparando o seu arranjo…' },
    layout: {
      contentDensity: 'airy',
      productCardStyle: 'shadow',
      cardHover: 'zoom',
      heroStyle: 'padrao',
    },
    texts: {
      manifestoText:
        'Flores dizem o que as palavras não alcançam. Cada buquê sai daqui montado à mão, pensando em quem vai receber.',
      ctaTitle: 'Celebre quem você ama',
      ctaSubtitle:
        'Escolha o arranjo, escreva o cartão e diga o endereço — cuidamos do resto.',
      announcementText: 'Entrega no mesmo dia para pedidos até 16h 🌸',
    },
    suggestedFields: ['cardMessage', 'deliveryInstructions'],
  },
  sobrio: {
    id: 'sobrio',
    label: 'Sóbrio',
    description:
      'Respeitoso e discreto, sem nenhuma animação. Para velório e homenagem.',
    segments: 'Funerária · Luto · Homenagens',
    colors: {
      primaryColor: '#2f3a4a',
      accentColor: '#8a94a3',
      backgroundColor: '#f7f7f6',
      announcementBg: '#2f3a4a',
    },
    typography: { fontPreset: 'moderno', cornerStyle: 'reto' },
    // Desligadas, e não "discretas": num contexto de luto, movimento na tela
    // lê como leviandade. É a decisão que define este tom.
    motion: 'off',
    loading: { loaderStyle: 'ponto', loaderSpeed: 'slow', loaderText: 'Um momento, por favor.' },
    layout: {
      contentDensity: 'airy',
      productCardStyle: 'clean',
      cardHover: 'none',
      heroStyle: 'minimal',
    },
    texts: {
      manifestoText:
        'Arranjos e coroas preparados com discrição e pontualidade, para acompanhar um momento que pede respeito.',
      ctaTitle: 'Precisa de um arranjo hoje?',
      ctaSubtitle:
        'Atendemos velórios da região com entrega no local e horário informados.',
      announcementText: 'Atendimento e entrega para velórios · 24 horas',
    },
    suggestedFields: ['deceased', 'deliveryInstructions', 'deliveryPhoto'],
  },
  corporativo: {
    id: 'corporativo',
    label: 'Corporativo',
    description: 'Direto e profissional, para contrato, recorrência e volume.',
    segments: 'B2B · Escritórios · Assinaturas',
    colors: {
      primaryColor: '#1f3a5f',
      accentColor: '#3f7d58',
      backgroundColor: '#f5f6f7',
      announcementBg: '#1f3a5f',
    },
    typography: { fontPreset: 'moderno', cornerStyle: 'suave' },
    motion: 'subtle',
    loading: { loaderStyle: 'linha', loaderSpeed: 'normal', loaderText: 'Processando…' },
    layout: {
      contentDensity: 'compact',
      productCardStyle: 'border',
      cardHover: 'zoom',
      heroStyle: 'padrao_invertido',
    },
    texts: {
      manifestoText:
        'Decoração floral recorrente para escritórios, recepções e eventos corporativos — com nota fiscal e prazo combinado.',
      ctaTitle: 'Peça uma proposta para a sua empresa',
      ctaSubtitle:
        'Planos semanais, quinzenais ou mensais, com faturamento em CNPJ.',
      announcementText: 'Atendemos empresas com faturamento mensal.',
    },
    suggestedFields: ['company', 'recurring', 'approval', 'deliveryPhoto'],
  },
  botanico: {
    id: 'botanico',
    label: 'Botânico',
    description: 'Educativo e natural, para quem vende durabilidade e cuidado.',
    segments: 'Plantas · Jardinagem · Terrários',
    colors: {
      primaryColor: '#3f4a34',
      accentColor: '#a9843f',
      backgroundColor: '#f4f2ea',
      announcementBg: '',
    },
    typography: { fontPreset: 'classico', cornerStyle: 'suave' },
    motion: 'subtle',
    loading: { loaderStyle: 'petala', loaderSpeed: 'slow', loaderText: 'Colhendo as novidades…' },
    layout: {
      contentDensity: 'balanced',
      productCardStyle: 'border',
      cardHover: 'swap',
      heroStyle: 'lateral_duplo',
    },
    texts: {
      manifestoText:
        'Plantas escolhidas pela origem e pelo cuidado que pedem. Vão embora com as instruções de rega e de luz.',
      ctaTitle: 'Leve a natureza para o seu espaço',
      ctaSubtitle:
        'Espécies para cada tipo de luz, com orientação de cuidado inclusa.',
      announcementText: 'Guia de cuidados junto com cada planta 🌿',
    },
    suggestedFields: ['restrictions', 'deliveryInstructions'],
  },
  festivo: {
    id: 'festivo',
    label: 'Festivo',
    description: 'Vibrante e urgente, para promoção, volume e giro rápido.',
    segments: 'Varejo rápido · Atacado · Datas de pico',
    colors: {
      primaryColor: '#a3235f',
      accentColor: '#e8781a',
      backgroundColor: '#fdf6ec',
      announcementBg: '#a3235f',
    },
    typography: { fontPreset: 'moderno', cornerStyle: 'romantico' },
    motion: 'full',
    loading: { loaderStyle: 'shimmer', loaderSpeed: 'fast', loaderText: 'Já vai! Separando tudo…' },
    layout: {
      contentDensity: 'compact',
      productCardStyle: 'shadow',
      cardHover: 'overlay',
      heroStyle: 'imersivo',
    },
    texts: {
      manifestoText:
        'Preço bom, retirada rápida e flores frescas todo dia. Do balcão para a festa em minutos.',
      ctaTitle: 'Escolheu? A gente separa agora',
      ctaSubtitle: 'Pedidos prontos para retirada em até 30 minutos.',
      announcementText: 'Promo da semana: buquês festivos com 15% 🎉',
    },
    suggestedFields: ['cardMessage'],
  },
}

/** Todas as partes — o caminho "aceitar tudo" do painel. */
export const ALL_BRAND_TONE_PARTS: readonly BrandTonePart[] = BRAND_TONE_PARTS

/**
 * Patch de tema de um tom, restrito às partes aceitas.
 *
 * `brandTone` é sempre escrito, mesmo quando nenhuma parte visual entra: é ele
 * que passa a decidir os textos padrão da biblioteca de mensagens e as
 * sugestões de campos — a loja pode querer só isso.
 */
export function brandTonePatch(
  tone: BrandTone,
  parts: readonly BrandTonePart[] = ALL_BRAND_TONE_PARTS,
): Partial<StoreTheme> {
  const definition = BRAND_TONE_DEFINITIONS[tone]
  const accepted = new Set(parts)
  return {
    brandTone: tone,
    ...(accepted.has('colors') ? definition.colors : {}),
    ...(accepted.has('typography') ? definition.typography : {}),
    ...(accepted.has('motion')
      ? { motion: definition.motion, ...definition.loading }
      : {}),
    ...(accepted.has('layout') ? definition.layout : {}),
    ...(accepted.has('texts') ? definition.texts : {}),
  }
}

/** Tom válido guardado no tema, ou `undefined` (loja sem tom escolhido). */
export function brandToneOf(theme?: Partial<StoreTheme>): BrandTone | undefined {
  const value = theme?.brandTone
  return BRAND_TONES.find((tone) => tone === value)
}
