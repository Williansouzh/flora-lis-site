/*
 * Guias da central de ajuda. Só a chave e a tela de destino ficam aqui: título,
 * passos e dicas vêm do catálogo (`admin.help.guides.<chave>`), nos três idiomas.
 */
export const HELP_GUIDES = [
  { key: 'firstSteps', href: '/admin/dashboard' },
  { key: 'products', href: '/admin/produtos' },
  { key: 'orders', href: '/admin/pedidos' },
  { key: 'delivery', href: '/admin/entregas' },
  { key: 'pickup', href: '/admin/retirada' },
  { key: 'frete', href: '/admin/frete' },
  { key: 'coupons', href: '/admin/cupons' },
  { key: 'pdv', href: '/admin/pdv' },
  { key: 'fiscal', href: '/admin/fiscal' },
  { key: 'reports', href: '/admin/metricas' },
  { key: 'appearance', href: '/admin/aparencia' },
] as const

export type HelpGuideKey = (typeof HELP_GUIDES)[number]['key']

export function findHelpGuide(key: string) {
  return HELP_GUIDES.find((guide) => guide.key === key)
}
