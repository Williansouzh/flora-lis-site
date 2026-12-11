/**
 * Modelos do cartão que acompanha o pedido.
 *
 * A loja cadastra a foto REAL de cada cartão que vende (frente e verso), diz
 * onde a mensagem cabe no verso e se ela é impressa ou escrita à mão. O
 * checkout desenha o cartão em 3D com a mensagem do cliente sendo escrita, e a
 * produção imprime exatamente o que o cliente viu.
 *
 * Coordenadas da área de texto em PORCENTAGEM do verso (0–100): a mesma área
 * serve para a prévia de 340 px no celular e para a impressão em milímetros.
 */

export const GIFT_CARD_FINISHES = ['printed', 'handwritten'] as const
export type GiftCardFinish = (typeof GIFT_CARD_FINISHES)[number]

/** Quantos modelos uma loja pode oferecer. Mais que isso vira rolagem no checkout. */
export const MAX_GIFT_CARD_TEMPLATES = 8

/** Limites do campo de mensagem — os mesmos do DTO da API. */
export const GIFT_CARD_MESSAGE_MAX = 300
export const GIFT_CARD_NAME_MAX = 60

/** Verso padrão quando a loja não fotografou o verso do cartão. */
export const DEFAULT_GIFT_CARD_BACK = '/cartoes/papel-verso.jpg'

export interface GiftCardTextBox {
  /** Canto superior esquerdo, em % da largura/altura do verso. */
  x: number
  y: number
  /** Tamanho, em % da largura/altura do verso. */
  w: number
  h: number
}

export interface GiftCardTemplate {
  /** Estável: é o que o pedido referencia. `[a-z0-9-]`. */
  id: string
  name: string
  /** Foto da frente (a arte). */
  frontImage: string
  /** Foto do verso, onde vai a mensagem. Vazio = papel padrão. */
  backImage: string
  finish: GiftCardFinish
  textBox: GiftCardTextBox
  /** Cor da tinta, `#rrggbb`. */
  inkColor: string
  /** Tamanho físico do cartão — define a proporção da prévia e a impressão. */
  widthMm: number
  heightMm: number
  /** Desligado = some do checkout, mas pedidos antigos continuam legíveis. */
  active: boolean
}

/**
 * O que o pedido guarda do modelo: uma CÓPIA, não uma referência. Mesma razão
 * do rótulo congelado dos campos extras — a loja pode trocar a foto ou apagar
 * o modelo amanhã, e a produção de hoje precisa imprimir o que o cliente viu.
 */
export type GiftCardTemplateSnapshot = Omit<GiftCardTemplate, 'active'>

export const DEFAULT_TEXT_BOX: GiftCardTextBox = { x: 12, y: 16, w: 76, h: 70 }

export const DEFAULT_INK: Record<GiftCardFinish, string> = {
  printed: '#3b2a24',
  handwritten: '#26304f',
}

/**
 * Modelos prontos para a loja começar antes de fotografar os próprios cartões.
 * Arte: pranchas botânicas de Pierre-Joseph Redouté em domínio público (CC0),
 * do Cleveland Museum of Art e da National Gallery of Art, via Wikimedia
 * Commons. Recortadas em 5:7 — ver `public/cartoes/CREDITOS.md`.
 */
export const STARTER_GIFT_CARD_TEMPLATES: GiftCardTemplate[] = [
  {
    id: 'redoute-rosas-brancas',
    name: 'Rosas brancas',
    frontImage: '/cartoes/redoute-rosas-brancas.jpg',
    backImage: '',
    finish: 'printed',
    textBox: DEFAULT_TEXT_BOX,
    inkColor: DEFAULT_INK.printed,
    widthMm: 100,
    heightMm: 140,
    active: true,
  },
  {
    id: 'redoute-rosa-silvestre',
    name: 'Rosa silvestre',
    frontImage: '/cartoes/redoute-rosa-silvestre.jpg',
    backImage: '',
    finish: 'printed',
    textBox: DEFAULT_TEXT_BOX,
    inkColor: DEFAULT_INK.printed,
    widthMm: 100,
    heightMm: 140,
    active: true,
  },
  {
    id: 'redoute-peonias',
    name: 'Peônias',
    frontImage: '/cartoes/redoute-peonias.jpg',
    backImage: '',
    finish: 'handwritten',
    textBox: DEFAULT_TEXT_BOX,
    inkColor: DEFAULT_INK.handwritten,
    widthMm: 100,
    heightMm: 140,
    active: true,
  },
]

export function activeGiftCardTemplates(
  templates: GiftCardTemplate[] | undefined,
): GiftCardTemplate[] {
  return (templates ?? []).filter((template) => template.active)
}

export function giftCardSnapshot(template: GiftCardTemplate): GiftCardTemplateSnapshot {
  const { active: _active, ...snapshot } = template
  return snapshot
}

export function giftCardBackImage(template: Pick<GiftCardTemplate, 'backImage'>): string {
  return template.backImage.trim() || DEFAULT_GIFT_CARD_BACK
}

/** Id novo para um modelo criado no painel. */
export function newGiftCardTemplateId(taken: string[]): string {
  for (let attempt = 0; attempt < 20; attempt++) {
    const id = `cartao-${Math.random().toString(36).slice(2, 8)}`
    if (!taken.includes(id)) return id
  }
  return `cartao-${Date.now().toString(36)}`
}

const ID_PATTERN = /^[a-z0-9-]{1,40}$/
const HEX_COLOR = /^#[0-9a-fA-F]{6}$/
/** Caminho do próprio site ou URL https (uploads vão para o storage da loja). */
const IMAGE_URL = /^(\/[^\s]*|https:\/\/[^\s]+)$/

function clamp(value: unknown, min: number, max: number): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined
  return Math.min(max, Math.max(min, Math.round(value * 10) / 10))
}

function sanitizeTextBox(input: unknown): GiftCardTextBox | undefined {
  const raw = input as Record<string, unknown> | null
  if (!raw || typeof raw !== 'object') return undefined
  const x = clamp(raw.x, 0, 90)
  const y = clamp(raw.y, 0, 90)
  const w = clamp(raw.w, 10, 100)
  const h = clamp(raw.h, 10, 100)
  if (x === undefined || y === undefined || w === undefined || h === undefined) return undefined
  // A área nunca passa da borda: o que não cabe é encolhido, não rejeitado.
  return { x, y, w: Math.min(w, 100 - x), h: Math.min(h, 100 - y) }
}

function sanitizeImage(value: unknown, allowEmpty: boolean): string | undefined {
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  if (!trimmed) return allowEmpty ? '' : undefined
  return trimmed.length <= 500 && IMAGE_URL.test(trimmed) ? trimmed : undefined
}

/**
 * Valida a lista enviada pelo painel. Mesmo contrato dos outros sanitizadores
 * do BFF: qualquer item inválido descarta a lista INTEIRA (`undefined`) em vez
 * de gravar metade — a loja veria um modelo sumir sem entender por quê.
 */
export function sanitizeGiftCardTemplates(input: unknown): GiftCardTemplate[] | undefined {
  if (!Array.isArray(input) || input.length > MAX_GIFT_CARD_TEMPLATES) return undefined
  const result: GiftCardTemplate[] = []
  const ids = new Set<string>()
  for (const item of input) {
    const raw = item as Record<string, unknown> | null
    if (!raw || typeof raw !== 'object') return undefined
    const id = typeof raw.id === 'string' ? raw.id : ''
    const name = typeof raw.name === 'string' ? raw.name.trim() : ''
    const frontImage = sanitizeImage(raw.frontImage, false)
    const backImage = sanitizeImage(raw.backImage ?? '', true)
    const finish = GIFT_CARD_FINISHES.find((candidate) => candidate === raw.finish)
    const textBox = sanitizeTextBox(raw.textBox)
    const inkColor = typeof raw.inkColor === 'string' && HEX_COLOR.test(raw.inkColor)
      ? raw.inkColor.toLowerCase()
      : undefined
    const widthMm = clamp(raw.widthMm, 50, 250)
    const heightMm = clamp(raw.heightMm, 50, 250)
    if (
      !ID_PATTERN.test(id) || ids.has(id) ||
      !name || name.length > 40 ||
      frontImage === undefined || backImage === undefined ||
      !finish || !textBox || !inkColor ||
      widthMm === undefined || heightMm === undefined ||
      typeof raw.active !== 'boolean'
    ) {
      return undefined
    }
    ids.add(id)
    result.push({
      id, name, frontImage, backImage, finish, textBox, inkColor,
      widthMm, heightMm, active: raw.active,
    })
  }
  return result
}
