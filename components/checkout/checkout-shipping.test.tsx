import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { UseFormRegister } from 'react-hook-form'
import ptBR from '@/messages/pt-BR'
import { checkoutLabelsFrom } from '@/lib/i18n/checkout-labels-resolve'
import type { CheckoutFormValues } from '@/lib/validations/checkout'
import type { ShippingQuote } from '@/types/shipping'
import {
  CheckoutShippingOptions,
  FALLBACK_CHOICE,
  LOCAL_CHOICE,
  shippingChoiceOptions,
} from './checkout-shipping'

function lookup(key: string, params?: Record<string, string>): string {
  const value = key
    .split('.')
    .reduce<unknown>((node, part) => (node as Record<string, unknown>)?.[part], ptBR.orders.checkout)
  if (typeof value !== 'string') throw new Error(`chave ausente: ${key}`)
  return Object.entries(params ?? {}).reduce((text, [name, replacement]) => text.replace(`{${name}}`, replacement), value)
}
const labels = checkoutLabelsFrom(lookup, (key) => lookup(key))

const pac = { serviceId: '1', name: 'PAC', carrier: 'Correios', price: 2314, carrierDays: 6, estimatedDays: 7, label: '' }
const sedex = { serviceId: '2', name: 'SEDEX', carrier: 'Correios', price: 3251, carrierDays: 2, estimatedDays: 3, label: '' }

function quote(overrides: Partial<ShippingQuote> = {}): ShippingQuote {
  return { available: true, reason: null, options: [pac, sedex], fallback: null, localZonePriority: 'both', ...overrides }
}

describe('shippingChoiceOptions', () => {
  it('sem cotação ou com frete nacional indisponível, não há o que escolher', () => {
    expect(shippingChoiceOptions(null, null, labels, 1500)).toEqual([])
    expect(shippingChoiceOptions(quote({ available: false, reason: 'not_connected', options: [] }), null, labels, 1500)).toEqual([])
  })

  it('CEP fora de zona local: só as transportadoras, com preço e prazo', () => {
    const options = shippingChoiceOptions(quote(), null, labels, 1500)
    expect(options.map((option) => option.id)).toEqual(['1', '2'])
    expect(options[0]).toMatchObject({ title: 'Correios · PAC', detail: 'Em até 7 dias úteis', fee: 2314, national: true })
  })

  it('CEP dentro de zona local: a entrega local vem primeiro, com a taxa da zona', () => {
    const options = shippingChoiceOptions(quote(), 'Centro', labels, 800)
    expect(options.map((option) => option.id)).toEqual([LOCAL_CHOICE, '1', '2'])
    expect(options[0]).toMatchObject({ title: 'Entrega local', detail: 'Centro', fee: 800, national: false })
  })

  it('cotação que falhou: oferece o frete a combinar, com a taxa da loja ou sem custo', () => {
    const flat = quote({ options: [], fallback: { mode: 'flat_rate', fee: 1500, message: 'Combinamos pelo WhatsApp.' } })
    expect(shippingChoiceOptions(flat, null, labels, 1500)).toEqual([
      { id: FALLBACK_CHOICE, title: 'Frete a combinar', detail: 'Combinamos pelo WhatsApp.', fee: 1500, national: false },
    ])
    const message = quote({ options: [], fallback: { mode: 'message', fee: 0, message: 'Combinamos pelo WhatsApp.' } })
    expect(shippingChoiceOptions(message, null, labels, 1500)[0]?.fee).toBe(0)
  })

  it('só a entrega local, sem transportadora nem frete a combinar: o bloco nem aparece', () => {
    expect(shippingChoiceOptions(quote({ options: [], reason: 'local_zone_only' }), 'Centro', labels, 800)).toEqual([])
  })
})

describe('CheckoutShippingOptions', () => {
  const register = vi.fn((name: string) => ({ name, onChange: vi.fn(), onBlur: vi.fn(), ref: vi.fn() })) as unknown as UseFormRegister<CheckoutFormValues>
  const options = shippingChoiceOptions(quote(), 'Centro', labels, 0)

  it('mostra a cotação em andamento', () => {
    render(<CheckoutShippingOptions options={[]} loading selected="" onSelect={vi.fn()} register={register} errors={{}} labels={labels} />)
    expect(screen.getByRole('status')).toHaveTextContent('Calculando o frete…')
  })

  it('entrega local grátis não pede documento; transportadora pede', () => {
    const { rerender } = render(
      <CheckoutShippingOptions options={options} loading={false} selected={LOCAL_CHOICE} onSelect={vi.fn()} register={register} errors={{}} labels={labels} />,
    )
    expect(screen.getByText('Grátis')).toBeInTheDocument()
    expect(screen.queryByLabelText('CPF ou CNPJ de quem recebe')).not.toBeInTheDocument()

    rerender(<CheckoutShippingOptions options={options} loading={false} selected="1" onSelect={vi.fn()} register={register} errors={{}} labels={labels} />)
    expect(screen.getByLabelText('CPF ou CNPJ de quem recebe')).toBeInTheDocument()
  })

  it('avisa qual opção o cliente escolheu', () => {
    const onSelect = vi.fn()
    render(<CheckoutShippingOptions options={options} loading={false} selected={LOCAL_CHOICE} onSelect={onSelect} register={register} errors={{}} labels={labels} />)
    fireEvent.click(screen.getByRole('radio', { name: /SEDEX/ }))
    expect(onSelect).toHaveBeenCalledWith('2')
  })
})
