/**
 * Textos do fluxo de compra, resolvidos uma vez e repassados.
 *
 * O caminho é card → visualização rápida → seletor de compra, e os três são
 * client components: `useTranslations` em qualquer um deles arrastaria o
 * runtime ICU (~11,7 KB gzip) para o bundle de TODO visitante, e o card de
 * produto aparece em quase toda página da vitrine (ADR-0010).
 *
 * Um objeto só, e não uma prop por texto: são nove, e nove props repetidas em
 * três níveis é ruído que ninguém lê.
 */
export const PURCHASE_KEYS = [
  'options',
  'variant',
  'quantity',
  'decrease',
  'increase',
  'addToCart',
  'added',
  'soldOut',
  'soldOutAria',
  'closeQuickView',
] as const

/*
 * O tipo DERIVA da lista, e não o contrário: assim acrescentar uma chave é uma
 * edição só, e o resolvedor não tem como esquecer de preenchê-la.
 */
export type PurchaseLabels = Record<(typeof PURCHASE_KEYS)[number], string>

/** Resolve o conjunto a partir de um tradutor do namespace `products.purchase`. */
export function purchaseLabelsFrom(t: (key: string) => string): PurchaseLabels {
  return Object.fromEntries(
    PURCHASE_KEYS.map((key) => [key, t(key)]),
  ) as PurchaseLabels
}
