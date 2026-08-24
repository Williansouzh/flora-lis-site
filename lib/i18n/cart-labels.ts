/**
 * Textos do carrinho, resolvidos no servidor.
 *
 * A gaveta e o item são client components — o carrinho é estado do navegador —,
 * então nenhum dos dois pode chamar `useTranslations` sem trazer o runtime ICU
 * para o bundle de todo visitante (ADR-0010). Quem resolve é o layout da
 * vitrine, que já é servidor, e passa daqui para baixo.
 */
export const CART_KEYS = [
  'title',
  'close',
  'empty',
  'emptyHint',
  'browse',
  'subtotal',
  'checkout',
  'paymentNote',
  'decrease',
  'increase',
] as const

export type CartLabels = Record<(typeof CART_KEYS)[number], string>
