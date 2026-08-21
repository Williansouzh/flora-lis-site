/**
 * Perfil da loja coletado na fase de descoberta do onboarding.
 *
 * Mora num módulo próprio, e não em `types/settings.ts`, por causa do BUNDLE:
 * o formulário público de cadastro (`components/site/store-signup-form.tsx`) é
 * client component e precisa só destas três exportações. Importando-as de
 * `settings.ts`, o módulo inteiro — todos os mapas de rótulo e dica que só o
 * painel usa — ia junto para o bundle da VITRINE, que roda com pouca folga no
 * budget. `settings.ts` reexporta daqui, então nada mais precisou mudar.
 */
export const STORE_PERSONALITIES = [
  'romantica',
  'sofisticada',
  'natural',
  'moderna',
  'vibrante',
] as const
export type StorePersonality = (typeof STORE_PERSONALITIES)[number]

export const STORE_PERSONALITY_LABELS: Record<StorePersonality, string> = {
  romantica: 'Romântica',
  sofisticada: 'Sofisticada',
  natural: 'Natural',
  moderna: 'Moderna',
  vibrante: 'Vibrante',
}
