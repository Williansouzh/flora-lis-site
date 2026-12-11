import type { AdminAppSettings } from '@/types/settings'
import type { GiftCardTemplate } from '@/types/gift-card'

export interface SettingsFormState {
  priceInput: string
  giftCardTemplates: GiftCardTemplate[]
  deliveryFeeInput: string
  alertEmails: string
  paymentGateway: 'none' | 'mercadopago'
  mpToken: string
  removeMpToken: boolean
  mpOfflineFallback: boolean
  pixKey: string
  pixReceiverName: string
  pixCity: string
  whatsappNumber: string
  dailyPick: string
  deliveryCutoff: string
  bouquetApproval: boolean
  bouquetWindow: string
  bouquetOnTimeout: 'ship' | 'hold'
}

export function initialSettingsForm(settings: AdminAppSettings): SettingsFormState {
  return {
    priceInput: (settings.giftCardPrice / 100).toFixed(2),
    giftCardTemplates: settings.giftCardTemplates ?? [],
    deliveryFeeInput: ((settings.deliveryFee ?? 0) / 100).toFixed(2),
    alertEmails: settings.alertEmails ?? '',
    paymentGateway: (settings.paymentGateway as SettingsFormState['paymentGateway']) ?? 'none',
    mpToken: '', removeMpToken: false,
    mpOfflineFallback: settings.mercadoPagoOfflineFallbackEnabled ?? false,
    pixKey: settings.pixKey ?? '', pixReceiverName: settings.pixReceiverName ?? '',
    pixCity: settings.pixCity ?? '', whatsappNumber: settings.whatsappNumber ?? '',
    dailyPick: settings.dailyPickProductId ?? '',
    deliveryCutoff: String(settings.deliveryTimeCutoffHour ?? 16),
    bouquetApproval: settings.bouquetApprovalEnabled ?? false,
    bouquetWindow: String(settings.bouquetApprovalWindowMinutes ?? 10),
    bouquetOnTimeout: settings.bouquetApprovalOnTimeout ?? 'ship',
  }
}

function cents(value: string) {
  return Math.round(Number.parseFloat(value.replace(',', '.')) * 100)
}

export function settingsPayload(form: SettingsFormState):
  | { ok: false; error: string }
  | { ok: true; payload: Record<string, unknown> } {
  const giftCardPrice = cents(form.priceInput)
  const deliveryFee = cents(form.deliveryFeeInput)
  const deliveryTimeCutoffHour = Number.parseInt(form.deliveryCutoff, 10)
  if (Number.isNaN(giftCardPrice) || giftCardPrice < 0 || Number.isNaN(deliveryFee) || deliveryFee < 0) {
    return { ok: false, error: 'Informe valores válidos (≥ R$ 0,00).' }
  }
  if (Number.isNaN(deliveryTimeCutoffHour) || deliveryTimeCutoffHour < 0 || deliveryTimeCutoffHour > 23) {
    return { ok: false, error: 'Hora de corte inválida (0–23).' }
  }
  const bouquetApprovalWindowMinutes = Number.parseInt(form.bouquetWindow, 10)
  if (
    Number.isNaN(bouquetApprovalWindowMinutes) ||
    bouquetApprovalWindowMinutes < 1 ||
    bouquetApprovalWindowMinutes > 240
  ) {
    return { ok: false, error: 'Prazo de aprovação do buquê inválido (1–240 minutos).' }
  }
  if (form.giftCardTemplates.some((template) => !template.name.trim() || !template.frontImage.trim())) {
    return { ok: false, error: 'Todo modelo de cartão precisa de nome e foto da frente.' }
  }
  const tokenPatch = form.mpToken.trim()
    ? { mercadoPagoAccessToken: form.mpToken.trim() }
    : form.removeMpToken ? { mercadoPagoAccessToken: '' } : {}
  return { ok: true, payload: {
    giftCardPrice, deliveryFee, alertEmails: form.alertEmails,
    giftCardTemplates: form.giftCardTemplates.map((template) => ({ ...template, name: template.name.trim() })),
    paymentGateway: form.paymentGateway,
    mercadoPagoOfflineFallbackEnabled: form.mpOfflineFallback,
    ...tokenPatch,
    pixKey: form.pixKey, pixReceiverName: form.pixReceiverName, pixCity: form.pixCity,
    whatsappNumber: form.whatsappNumber, deliveryTimeCutoffHour,
    dailyPickProductId: form.dailyPick,
    bouquetApprovalEnabled: form.bouquetApproval,
    bouquetApprovalWindowMinutes,
    bouquetApprovalOnTimeout: form.bouquetOnTimeout,
  } }
}
