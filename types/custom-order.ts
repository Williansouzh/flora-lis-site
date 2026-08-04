export const CUSTOM_ORDER_OCCASIONS = [
  'aniversario',
  'romance',
  'luto',
  'agradecimento',
  'nascimento',
  'casamento',
  'outro',
] as const
export type CustomOrderOccasion = (typeof CUSTOM_ORDER_OCCASIONS)[number]

export const CUSTOM_ORDER_OCCASION_LABELS: Record<CustomOrderOccasion, string> = {
  aniversario: 'Aniversário',
  romance: 'Romance',
  luto: 'Luto',
  agradecimento: 'Agradecimento',
  nascimento: 'Nascimento',
  casamento: 'Casamento',
  outro: 'Outra ocasião',
}

export const CUSTOM_ORDER_CONTAINERS = [
  'cesta_vime',
  'caixa',
  'vaso',
  'buque_papel',
  'outro',
] as const
export type CustomOrderContainer = (typeof CUSTOM_ORDER_CONTAINERS)[number]

export const CUSTOM_ORDER_CONTAINER_LABELS: Record<CustomOrderContainer, string> = {
  cesta_vime: 'Cesta de vime',
  caixa: 'Caixa',
  vaso: 'Vaso',
  buque_papel: 'Buquê em papel',
  outro: 'Outro',
}

export const CUSTOM_ORDER_SIZES = ['pequeno', 'medio', 'grande'] as const
export type CustomOrderSize = (typeof CUSTOM_ORDER_SIZES)[number]

export const CUSTOM_ORDER_SIZE_LABELS: Record<CustomOrderSize, string> = {
  pequeno: 'Pequena',
  medio: 'Média',
  grande: 'Grande',
}

export const CUSTOM_ORDER_COLOR_PALETTES = [
  'brancas',
  'rosa_pastel',
  'vermelhas_vibrantes',
  'tons_outono',
  'mix_colorido',
] as const
export type CustomOrderColorPalette = (typeof CUSTOM_ORDER_COLOR_PALETTES)[number]

export const CUSTOM_ORDER_COLOR_PALETTE_LABELS: Record<CustomOrderColorPalette, string> = {
  brancas: 'Brancas',
  rosa_pastel: 'Rosa/pastel',
  vermelhas_vibrantes: 'Vermelhas/vibrantes',
  tons_outono: 'Tons de outono',
  mix_colorido: 'Mix colorido',
}

export const CUSTOM_ORDER_FLOWER_PREFERENCES = [
  'rosas',
  'girassois',
  'lirios',
  'orquideas',
  'hortensias',
  'sem_preferencia',
] as const
export type CustomOrderFlowerPreference = (typeof CUSTOM_ORDER_FLOWER_PREFERENCES)[number]

export const CUSTOM_ORDER_FLOWER_PREFERENCE_LABELS: Record<CustomOrderFlowerPreference, string> = {
  rosas: 'Rosas',
  girassois: 'Girassóis',
  lirios: 'Lírios',
  orquideas: 'Orquídeas',
  hortensias: 'Hortênsias',
  sem_preferencia: 'Sem preferência — surpreenda',
}

export const CUSTOM_ORDER_BUDGET_RANGES = [
  'ate_100',
  '100_200',
  '200_350',
  'acima_350',
  'sem_preferencia',
] as const
export type CustomOrderBudgetRange = (typeof CUSTOM_ORDER_BUDGET_RANGES)[number]

export const CUSTOM_ORDER_BUDGET_LABELS: Record<CustomOrderBudgetRange, string> = {
  ate_100: 'Até R$ 100',
  '100_200': 'R$ 100 a R$ 200',
  '200_350': 'R$ 200 a R$ 350',
  acima_350: 'Acima de R$ 350',
  sem_preferencia: 'Não sei, me sugiram',
}

export const CUSTOM_ORDER_STATUSES = ['pending', 'quoted', 'approved', 'rejected'] as const
export type CustomOrderStatus = (typeof CUSTOM_ORDER_STATUSES)[number]

export const CUSTOM_ORDER_STATUS_LABELS: Record<CustomOrderStatus, string> = {
  pending: 'Aguardando orçamento',
  quoted: 'Orçado',
  approved: 'Aprovado',
  rejected: 'Recusado',
}

export interface CustomOrderRequest {
  id: string
  customerName: string
  customerPhone: string
  customerEmail: string
  occasion: CustomOrderOccasion | null
  containerType: CustomOrderContainer
  size: CustomOrderSize
  colorPalette: CustomOrderColorPalette[]
  flowerPreferences: CustomOrderFlowerPreference[]
  ribbon: string
  cardMessage: string
  budgetRange: CustomOrderBudgetRange | null
  desiredDate: string | null
  notes: string
  status: CustomOrderStatus
  quotedPrice: number | null
  adminNotes: string
  createdAt: string
  updatedAt: string
}
