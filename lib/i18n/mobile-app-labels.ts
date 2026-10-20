/**
 * Textos do cartão de QR code de "App móvel", resolvidos no servidor.
 *
 * O cartão é client component (gera o QR e conta o tempo no navegador), então
 * recebe os textos prontos em vez de chamar `useTranslations` (ADR-0010).
 * `validFor` é template: `{time}` só existe depois de gerar o código.
 */
export const MOBILE_APP_PAIRING_KEYS = [
  'pairTitle',
  'stepOpen',
  'stepScan',
  'stepPoint',
  'generate',
  'regenerate',
  'generating',
  'placeholder',
  'expired',
  'validFor',
  'qrAlt',
  'warning',
  'error',
] as const

export type MobileAppPairingLabels = Record<(typeof MOBILE_APP_PAIRING_KEYS)[number], string>
