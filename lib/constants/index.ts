import { CATEGORY_LABELS, PRODUCT_CATEGORIES } from '@/types/product'

export { CATEGORY_LABELS, PRODUCT_CATEGORIES } from '@/types/product'

/**
 * Configurações da loja. Lidas de variáveis de ambiente quando disponíveis,
 * com fallback seguro para desenvolvimento. Ver `.env.example`.
 */
export const STORE_NAME = 'Flora & Lis'

/** Número do WhatsApp em formato internacional, somente dígitos (ex: 5511999999999). */
export const WHATSAPP_NUMBER =
  process.env.NEXT_PUBLIC_WHATSAPP_NUMBER ?? '5511999999999'

/** Chave Pix exibida no checkout (não processa pagamento real nesta fase). */
export const PIX_KEY = process.env.NEXT_PUBLIC_PIX_KEY ?? 'contato@floraelis.com.br'

export const PIX_RECEIVER_NAME = 'Flora & Lis Floricultura LTDA'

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
