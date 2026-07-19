import { CATEGORY_LABELS, PRODUCT_CATEGORIES } from '@/types/product'

export { CATEGORY_LABELS, PRODUCT_CATEGORIES } from '@/types/product'

/**
 * Nome exibido apenas como FALLBACK, quando a loja do tenant ainda não foi
 * resolvida (ex.: erro de rede na API). O nome real vem sempre do tenant.
 *
 * NÃO adicione aqui chave Pix nem WhatsApp: no SaaS multi-tenant esses dados
 * são POR LOJA (Settings do tenant). Uma constante global faria o cliente
 * pagar/contatar a plataforma em vez da floricultura.
 */
export const STORE_NAME = 'Flora & Lis'

/**
 * Preço do cartão com mensagem (centavos), só para EXIBIÇÃO no checkout.
 * O valor cobrado é sempre o do servidor (`GIFT_CARD_PRICE` da API).
 */
export const GIFT_CARD_PRICE = Number(
  process.env.NEXT_PUBLIC_GIFT_CARD_PRICE ?? '590',
)

export const CATEGORY_OPTIONS = PRODUCT_CATEGORIES.map((value) => ({
  value,
  label: CATEGORY_LABELS[value],
}))

export const BRAZILIAN_STATES = [
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA',
  'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN',
  'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO',
] as const
