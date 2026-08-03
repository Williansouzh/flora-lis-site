import { describe, expect, it } from 'vitest'
import type { AdminAppSettings } from '@/types/settings'
import { initialSettingsForm, settingsPayload, type SettingsFormState } from './settings-form-model'

const settings: AdminAppSettings = {
  giftCardPrice: 590,
  deliveryFee: 1500,
  alertEmails: 'ops@flora.test',
  paymentGateway: 'mercadopago',
  mercadoPagoOfflineFallbackEnabled: true,
  pixKey: 'pix@flora.test',
  pixReceiverName: 'Flora',
  pixCity: 'FORTALEZA',
  whatsappNumber: '5585999999999',
  deliveryTimeCutoffHour: 15,
  dailyPickProductId: 'p1',
}

const form = (patch: Partial<SettingsFormState> = {}) => ({ ...initialSettingsForm(settings), ...patch })

describe('settings form model', () => {
  it('maps persisted settings and applies safe defaults', () => {
    expect(initialSettingsForm(settings)).toMatchObject({ priceInput: '5.90', deliveryFeeInput: '15.00', dailyPick: 'p1' })
    expect(initialSettingsForm({ giftCardPrice: 0 })).toMatchObject({
      deliveryFeeInput: '0.00', paymentGateway: 'none', deliveryCutoff: '16', removeMpToken: false,
    })
  })

  it.each(['oops', '-1'])('rejects invalid monetary value %s', (priceInput) => {
    expect(settingsPayload(form({ priceInput }))).toEqual({ ok: false, error: 'Informe valores válidos (≥ R$ 0,00).' })
  })

  it.each(['x', '-1', '24'])('rejects invalid cutoff %s', (deliveryCutoff) => {
    expect(settingsPayload(form({ deliveryCutoff }))).toEqual({ ok: false, error: 'Hora de corte inválida (0–23).' })
  })

  it('normalizes comma decimals and all public fields', () => {
    const result = settingsPayload(form({ priceInput: '7,95', deliveryFeeInput: '0,00' }))
    expect(result).toEqual({ ok: true, payload: expect.objectContaining({
      giftCardPrice: 795, deliveryFee: 0, alertEmails: 'ops@flora.test', pixKey: 'pix@flora.test',
      whatsappNumber: '5585999999999', deliveryTimeCutoffHour: 15, dailyPickProductId: 'p1',
    }) })
  })

  it('trims a replacement token and gives it precedence over removal', () => {
    const result = settingsPayload(form({ mpToken: ' APP_USR-new ', removeMpToken: true }))
    expect(result.ok && result.payload.mercadoPagoAccessToken).toBe('APP_USR-new')
  })

  it('only sends the secret field when changed or removed', () => {
    const unchanged = settingsPayload(form())
    const removed = settingsPayload(form({ removeMpToken: true }))
    expect(unchanged.ok && unchanged.payload).not.toHaveProperty('mercadoPagoAccessToken')
    expect(removed.ok && removed.payload.mercadoPagoAccessToken).toBe('')
  })
})
