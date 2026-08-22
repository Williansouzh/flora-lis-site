import {fireEvent, screen} from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { AdminAppSettings } from '@/types/settings'
import { PaymentSettings } from './payment-settings'
import { initialSettingsForm } from './settings-form-model'
import { StoreOperationsSettings } from './store-operations-settings'
import { renderWithIntl } from '@/lib/i18n/test-utils'

const settings: AdminAppSettings = {
  giftCardPrice: 590, deliveryFee: 1500, paymentGateway: 'none', mercadoPagoAccessTokenConfigured: true,
}
const baseForm = initialSettingsForm(settings)

describe('StoreOperationsSettings', () => {
  it('patches prices, cutoff and curated product', () => {
    const patch = vi.fn()
    renderWithIntl(<StoreOperationsSettings settings={settings} form={baseForm} patch={patch}
      products={[{ id: 'p1', name: 'Rosas', stock: 0 }]} />)
    fireEvent.change(screen.getByLabelText('Preço (R$)'), { target: { value: '8,90' } })
    fireEvent.change(screen.getByLabelText(/Hora de corte/), { target: { value: '14' } })
    fireEvent.change(screen.getByLabelText('Arranjo do dia'), { target: { value: 'p1' } })
    expect(patch).toHaveBeenCalledWith({ priceInput: '8,90' })
    expect(patch).toHaveBeenCalledWith({ deliveryCutoff: '14' })
    expect(patch).toHaveBeenCalledWith({ dailyPick: 'p1' })
    expect(screen.getByRole('option', { name: 'Rosas — esgotado' })).toBeInTheDocument()
  })

  it('sanitizes WhatsApp and warns when a selection becomes inactive', () => {
    const patch = vi.fn()
    renderWithIntl(<StoreOperationsSettings settings={settings} form={{ ...baseForm, dailyPick: 'gone' }} patch={patch} products={[]} />)
    fireEvent.change(screen.getByLabelText(/Número da loja/), { target: { value: '+55 (85) 9999-0000' } })
    expect(patch).toHaveBeenCalledWith({ whatsappNumber: '558599990000' })
    expect(screen.getByText(/não está mais ativo/)).toBeInTheDocument()
  })
})

describe('PaymentSettings', () => {
  it('warns about missing Pix and patches receiver fields', () => {
    const patch = vi.fn()
    renderWithIntl(<PaymentSettings settings={settings} form={baseForm} patch={patch} />)
    expect(screen.getByText(/não geram código de pagamento/)).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Chave Pix', { exact: false }), { target: { value: 'pix@flora.test' } })
    fireEvent.change(screen.getByLabelText('Cidade'), { target: { value: 'FORTALEZA' } })
    expect(patch).toHaveBeenCalledWith({ pixKey: 'pix@flora.test' })
    expect(patch).toHaveBeenCalledWith({ pixCity: 'FORTALEZA' })
  })

  it('shows gateway credentials and toggles token removal', () => {
    const patch = vi.fn()
    const form = { ...baseForm, paymentGateway: 'mercadopago' as const }
    renderWithIntl(<PaymentSettings settings={settings} form={form} patch={patch} />)
    expect(screen.getByText(/Token armazenado/)).toBeInTheDocument()
    fireEvent.change(screen.getByPlaceholderText(/Token salvo/), { target: { value: 'new-token' } })
    fireEvent.click(screen.getByRole('button', { name: 'Remover token salvo' }))
    expect(patch).toHaveBeenCalledWith({ mpToken: 'new-token', removeMpToken: false })
    expect(patch).toHaveBeenCalledWith({ mpToken: '', removeMpToken: true })
  })

  it('requires Pix when direct fallback is active', () => {
    renderWithIntl(<PaymentSettings settings={settings}
      form={{ ...baseForm, paymentGateway: 'mercadopago', mpOfflineFallback: true }} patch={vi.fn()} />)
    expect(screen.getByRole('alert')).toHaveTextContent(/Configure a chave Pix/)
  })
})
