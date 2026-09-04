import { fireEvent, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { UseFormRegister } from 'react-hook-form'
import type { CheckoutFormValues } from '@/lib/validations/checkout'
import type { PickupPoint } from '@/types/pickup-point'
import { renderWithIntl } from '@/lib/i18n/test-utils'
import {
  CheckoutCustomerSection,
  CheckoutFulfillmentSection,
} from './checkout-core-sections'
import ptBR from '@/messages/pt-BR'
import { checkoutLabelsFrom } from '@/lib/i18n/checkout-labels-resolve'

/* Os rótulos vêm do servidor em produção; no teste, direto do catálogo. */
const DELIVERY_WINDOW_LABELS = ptBR.orders.deliveryWindow

/*
 * O mesmo resolvedor da página, alimentado pelo catálogo real. Montar o objeto
 * à mão aqui deixaria o teste passar com chaves que não existem — que é
 * justamente o defeito que ele deveria pegar.
 */
function lookup(key: string, params?: Record<string, string>): string {
  const value = key
    .split('.')
    .reduce<unknown>(
      (node, part) => (node as Record<string, unknown>)?.[part],
      ptBR.orders.checkout,
    )
  if (typeof value !== 'string') throw new Error(`chave ausente: ${key}`)
  return Object.entries(params ?? {}).reduce(
    (text, [name, replacement]) => text.replace(`{${name}}`, replacement),
    value,
  )
}

const CHECKOUT_LABELS = checkoutLabelsFrom(lookup, (key) => lookup(key))

function createRegister() {
  return vi.fn((name: string) => ({
    name,
    onChange: vi.fn(),
    onBlur: vi.fn(),
    ref: vi.fn(),
  })) as unknown as UseFormRegister<CheckoutFormValues>
}

const pickupPoint: PickupPoint = {
  id: 'point-1',
  name: 'Loja Centro',
  street: 'Rua das Flores',
  number: '10',
  complement: 'Sala 2',
  neighborhood: 'Centro',
  city: 'Fortaleza',
  state: 'CE',
  zipCode: '60000-000',
  hours: '9h–18h',
  isActive: true,
  createdAt: '2026-08-03T00:00:00.000Z',
  updatedAt: '2026-08-03T00:00:00.000Z',
}

describe('CheckoutCustomerSection', () => {
  it('renders customer fields, delivery constraints and all time windows', () => {
    renderWithIntl(
      <CheckoutCustomerSection
        deliveryWindowLabels={DELIVERY_WINDOW_LABELS}
        labels={CHECKOUT_LABELS}
        register={createRegister()}
        errors={{}}
        minDeliveryDate="2026-08-04"
      />,
    )

    expect(screen.getByLabelText('Nome completo')).toBeInTheDocument()
    expect(screen.getByLabelText('Para que serve o e-mail')).toBeInTheDocument()
    expect(screen.getByLabelText('Data desejada')).toHaveAttribute(
      'min',
      '2026-08-04',
    )
    expect(
      screen.getByLabelText('Horário de entrega').querySelectorAll('option')
        .length,
    ).toBeGreaterThan(1)
  })
})

describe('CheckoutFulfillmentSection', () => {
  it('disables pickup when no active point exists and shows the standard fee', () => {
    renderWithIntl(
      <CheckoutFulfillmentSection
        register={createRegister()}
        labels={CHECKOUT_LABELS}
        errors={{}}
        pickupPoints={[]}
        isPickup={false}
        initialDeliveryFee={1500}
        zoneQuote={null}
        cepLoading={false}
        cepError={null}
        lookupCep={vi.fn()}
      />,
    )

    expect(
      screen.getByRole('radio', { name: /Retirar em um ponto/ }),
    ).toBeDisabled()
    expect(screen.getByText('Indisponível no momento.')).toBeInTheDocument()
    expect(screen.getByText(/R\$ 15,00/)).toBeInTheDocument()
    expect(screen.getByText('Endereço de entrega')).toBeInTheDocument()
  })

  it('renders a free zone quote and runs RHF blur before the CEP lookup', () => {
    const register = createRegister()
    const lookupCep = vi.fn()
    renderWithIntl(
      <CheckoutFulfillmentSection
        register={register}
        labels={CHECKOUT_LABELS}
        errors={{}}
        pickupPoints={[pickupPoint]}
        isPickup={false}
        initialDeliveryFee={1500}
        zoneQuote={{ zoneName: 'Centro', fee: 0 }}
        cepLoading
        cepError="CEP incompleto."
        lookupCep={lookupCep}
      />,
    )

    const cep = screen.getByLabelText('CEP')
    fireEvent.blur(cep, { target: { value: '60000-000' } })

    expect(screen.getByText('Frete grátis')).toBeInTheDocument()
    expect(screen.getByText(/Frete para Centro:/)).toHaveTextContent('grátis')
    expect(screen.getByText('CEP incompleto.')).toBeInTheDocument()
    expect(screen.getByLabelText('Consultando CEP')).toBeInTheDocument()
    expect(lookupCep).toHaveBeenCalledWith('60000-000')
  })

  it('formats a paid zone quote', () => {
    renderWithIntl(
      <CheckoutFulfillmentSection
        register={createRegister()}
        labels={CHECKOUT_LABELS}
        errors={{}}
        pickupPoints={[]}
        isPickup={false}
        initialDeliveryFee={1500}
        zoneQuote={{ zoneName: 'Aldeota', fee: 725 }}
        cepLoading={false}
        cepError={null}
        lookupCep={vi.fn()}
      />,
    )

    expect(screen.getAllByText(/R\$ 7,25/)).toHaveLength(2)
  })

  it('shows only the selected pickup flow and its details', () => {
    renderWithIntl(
      <CheckoutFulfillmentSection
        register={createRegister()}
        labels={CHECKOUT_LABELS}
        errors={{}}
        pickupPoints={[pickupPoint]}
        selectedPickupId="point-1"
        isPickup
        initialDeliveryFee={1500}
        zoneQuote={null}
        cepLoading={false}
        cepError={null}
        lookupCep={vi.fn()}
      />,
    )

    expect(screen.queryByText('Endereço de entrega')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Escolha o local')).toContainElement(
      screen.getByRole('option', { name: /Loja Centro/ }),
    )
    expect(screen.getByText('Loja Centro')).toBeInTheDocument()
    expect(screen.getByText(/Sala 2/)).toBeInTheDocument()
  })
})
