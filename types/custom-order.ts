/*
 * Os RÓTULOS destes enums vivem no catálogo (`customOrder.*`). Vocabulário
 * compartilhado entre o configurador da vitrine e o painel — os valores
 * continuam sendo os identificadores persistidos.
 */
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


export const CUSTOM_ORDER_CONTAINERS = [
  'cesta_vime',
  'caixa',
  'vaso',
  'buque_papel',
  'outro',
] as const
export type CustomOrderContainer = (typeof CUSTOM_ORDER_CONTAINERS)[number]


export const CUSTOM_ORDER_SIZES = ['pequeno', 'medio', 'grande'] as const
export type CustomOrderSize = (typeof CUSTOM_ORDER_SIZES)[number]


export const CUSTOM_ORDER_COLOR_PALETTES = [
  'brancas',
  'rosa_pastel',
  'vermelhas_vibrantes',
  'tons_outono',
  'mix_colorido',
] as const
export type CustomOrderColorPalette = (typeof CUSTOM_ORDER_COLOR_PALETTES)[number]


export const CUSTOM_ORDER_FLOWER_PREFERENCES = [
  'rosas',
  'girassois',
  'lirios',
  'orquideas',
  'hortensias',
  'sem_preferencia',
] as const
export type CustomOrderFlowerPreference = (typeof CUSTOM_ORDER_FLOWER_PREFERENCES)[number]


/*
 * Sugestões de fita do configurador. O pedido guarda o TEXTO (campo `ribbon`,
 * livre, até 80 caracteres): o chip só preenche o campo com o nome da cor.
 */
export const CUSTOM_ORDER_RIBBON_PRESETS = ['vinho', 'rose', 'dourada', 'musgo', 'branca'] as const
export type CustomOrderRibbonPreset = (typeof CUSTOM_ORDER_RIBBON_PRESETS)[number]


export const CUSTOM_ORDER_BUDGET_RANGES = [
  'ate_100',
  '100_200',
  '200_350',
  'acima_350',
  'sem_preferencia',
] as const
export type CustomOrderBudgetRange = (typeof CUSTOM_ORDER_BUDGET_RANGES)[number]


export const CUSTOM_ORDER_STATUSES = ['pending', 'quoted', 'approved', 'rejected'] as const
export type CustomOrderStatus = (typeof CUSTOM_ORDER_STATUSES)[number]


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
