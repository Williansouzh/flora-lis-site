/** Frete nacional (Melhor Envio): contratos da API .NET usados pelo painel e pelo checkout. Valores em centavos. */

export interface ShippingPackage {
  weightGrams: number | null
  heightCm: number | null
  widthCm: number | null
  lengthCm: number | null
}

export type ShippingFallbackMode = 'flat_rate' | 'message'
export type LocalZonePriority = 'both' | 'local_only'

export interface ShippingSettings {
  enabled: boolean
  originZip: string
  senderName: string
  senderEmail: string
  senderPhone: string
  senderDocument: string
  street: string
  number: string
  complement: string
  neighborhood: string
  city: string
  state: string
  extraProductionDays: number
  defaultPackage: ShippingPackage
  enabledServices: string[]
  fallbackMode: ShippingFallbackMode
  fallbackMessage: string
  localZonePriority: LocalZonePriority
  /** `true` = declaração de conteúdo (sem NF-e); `false` = a chave da NF-e vai em cada etiqueta. */
  nonCommercial: boolean
  updatedAt: string | null
}

export interface ShippingSettingsResponse {
  settings: ShippingSettings
  /** O que falta para ativar o frete (mensagens prontas); vazio = pronta. */
  readiness: string[]
}

export interface ShippingConnection {
  configured: boolean
  connected: boolean
  /** `connected` | `needs_reauth` | vazio (nunca conectou). */
  status: string
  environment: string
  connectedAt: string | null
  accessExpiresAt: string | null
  refreshExpiresAt: string | null
}

export interface ShippingOption {
  serviceId: string
  name: string
  carrier: string
  price: number
  carrierDays: number
  estimatedDays: number
  label: string
}

export interface ShippingQuote {
  available: boolean
  /** Por que não há opções: `plan_not_allowed`, `not_enabled`, `not_connected`, `no_service`, `unavailable`, `local_zone_only`. */
  reason: string | null
  options: ShippingOption[]
  /** Preenchido quando o frete deveria existir mas não foi possível cotar (a venda não trava). */
  fallback: { mode: ShippingFallbackMode; fee: number; message: string } | null
  localZonePriority: LocalZonePriority
}

export type ShippingLabelStatus = 'carted' | 'purchased' | 'generated' | 'cancelled'

export interface ShippingLabel {
  orderId: string
  status: ShippingLabelStatus
  protocol: string
  trackingCode: string
  /** Estado do envio no Melhor Envio (`released`, `posted`, `delivered`...). */
  shipmentStatus: string
  priceCents: number
  printUrl: string
  lastError: string
  createdAt: string
  updatedAt: string
}
