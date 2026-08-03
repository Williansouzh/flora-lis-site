import type { AdminAppSettings } from '@/types/settings'

export interface SettingsFormState {
  priceInput: string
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
}

export function initialSettingsForm(settings: AdminAppSettings): SettingsFormState {
  return {
    priceInput: (settings.giftCardPrice / 100).toFixed(2),
    deliveryFeeInput: ((settings.deliveryFee ?? 0) / 100).toFixed(2),
    alertEmails: settings.alertEmails ?? '',
    paymentGateway: (settings.paymentGateway as SettingsFormState['paymentGateway']) ?? 'none',
    mpToken: '', removeMpToken: false,
    mpOfflineFallback: settings.mercadoPagoOfflineFallbackEnabled ?? false,
    pixKey: settings.pixKey ?? '', pixReceiverName: settings.pixReceiverName ?? '',
    pixCity: settings.pixCity ?? '', whatsappNumber: settings.whatsappNumber ?? '',
    dailyPick: settings.dailyPickProductId ?? '',
    deliveryCutoff: String(settings.deliveryTimeCutoffHour ?? 16),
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
  const tokenPatch = form.mpToken.trim()
    ? { mercadoPagoAccessToken: form.mpToken.trim() }
    : form.removeMpToken ? { mercadoPagoAccessToken: '' } : {}
  return { ok: true, payload: {
    giftCardPrice, deliveryFee, alertEmails: form.alertEmails,
    paymentGateway: form.paymentGateway,
    mercadoPagoOfflineFallbackEnabled: form.mpOfflineFallback,
    ...tokenPatch,
    pixKey: form.pixKey, pixReceiverName: form.pixReceiverName, pixCity: form.pixCity,
    whatsappNumber: form.whatsappNumber, deliveryTimeCutoffHour,
    dailyPickProductId: form.dailyPick,
  } }
}
