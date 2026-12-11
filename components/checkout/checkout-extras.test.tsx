import { fireEvent, render, screen } from '@testing-library/react'
import { CHECKOUT_LABELS_FIXTURE } from '@/lib/i18n/checkout-labels.fixture'
import { describe, expect, it, vi } from 'vitest'
import type { UseFormRegister } from 'react-hook-form'
import type { CheckoutFormValues } from '@/lib/validations/checkout'
import {
  CheckoutActions,
  CheckoutCouponSection,
  CheckoutGiftCardSection,
  PickupDetails,
} from './checkout-extras'

const register = ((name: string) => ({
  name,
  onChange: vi.fn(),
  onBlur: vi.fn(),
  ref: vi.fn(),
})) as UseFormRegister<CheckoutFormValues>

describe('CheckoutCouponSection', () => {
  it('normalizes input, applies and exposes the server error', () => {
    const setInput = vi.fn()
    const apply = vi.fn()
    render(
      <CheckoutCouponSection
        labels={CHECKOUT_LABELS_FIXTURE}
        input="flora"
        setInput={setInput}
        status="error"
        error="Cupom expirado."
        appliedCode={null}
        apply={apply}
        remove={vi.fn()}
      />,
    )

    fireEvent.change(screen.getByLabelText('Código do cupom'), {
      target: { value: 'novo10' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar' }))

    expect(setInput).toHaveBeenCalledWith('NOVO10')
    expect(apply).toHaveBeenCalled()
    expect(screen.getByText('Cupom expirado.')).toBeInTheDocument()
  })

  it('shows and removes an applied coupon', () => {
    const remove = vi.fn()
    render(
      <CheckoutCouponSection
        labels={CHECKOUT_LABELS_FIXTURE}
        input=""
        setInput={vi.fn()}
        status="applied"
        error={null}
        appliedCode="FLORA10"
        apply={vi.fn()}
        remove={remove}
      />,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Remover cupom' }))
    expect(remove).toHaveBeenCalled()
    expect(screen.getByText('FLORA10')).toBeInTheDocument()
  })

  it('disables empty and loading submissions', () => {
    const { rerender } = render(
      <CheckoutCouponSection
        labels={CHECKOUT_LABELS_FIXTURE}
        input=" "
        setInput={vi.fn()}
        status="idle"
        error={null}
        appliedCode={null}
        apply={vi.fn()}
        remove={vi.fn()}
      />,
    )
    expect(screen.getByRole('button', { name: 'Aplicar' })).toBeDisabled()

    rerender(
      <CheckoutCouponSection
        labels={CHECKOUT_LABELS_FIXTURE}
        input="FLORA"
        setInput={vi.fn()}
        status="loading"
        error={null}
        appliedCode={null}
        apply={vi.fn()}
        remove={vi.fn()}
      />,
    )
    expect(screen.getByRole('button')).toBeDisabled()
  })
})

describe('CheckoutGiftCardSection', () => {
  it('keeps conditional fields unmounted while disabled', () => {
    render(
      <CheckoutGiftCardSection
        labels={CHECKOUT_LABELS_FIXTURE}
        enabled={false}
        price={500}
        message=""
        recipient=""
        register={register}
        errors={{}}
      />,
    )
    expect(screen.queryByLabelText('Mensagem')).not.toBeInTheDocument()
    expect(screen.getByText('+ R$ 5,00')).toBeInTheDocument()
  })

  it('renders counter, validation and an exact recipient preview', () => {
    render(
      <CheckoutGiftCardSection
        labels={CHECKOUT_LABELS_FIXTURE}
        enabled
        price={500}
        message="Com carinho"
        recipient=" Ana "
        register={register}
        errors={{
          giftCard: {
            message: { type: 'custom', message: 'Mensagem obrigatória.' },
          },
        }}
      />,
    )
    expect(screen.getByText('11/300')).toBeInTheDocument()
    expect(screen.getByText('Para: Ana. Com carinho')).toBeInTheDocument()
    expect(screen.getByText('Mensagem obrigatória.')).toBeInTheDocument()
  })
})

describe('CheckoutGiftCardSection com modelos de cartão', () => {
  const template = {
    id: 'rosas-brancas',
    name: 'Rosas brancas',
    frontImage: '/cartoes/redoute-rosas-brancas.jpg',
    backImage: '',
    finish: 'printed' as const,
    textBox: { x: 12, y: 16, w: 76, h: 70 },
    inkColor: '#3b2a24',
    widthMm: 100,
    heightMm: 140,
    active: true,
  }
  const templates = [template, { ...template, id: 'peonias', name: 'Peônias' }]

  it('mostra a escolha de modelo e troca a prévia de texto pelo cartão', () => {
    render(
      <CheckoutGiftCardSection
        labels={CHECKOUT_LABELS_FIXTURE}
        enabled
        price={500}
        message="Com carinho"
        recipient="Ana"
        templates={templates}
        templateId="peonias"
        register={register}
        errors={{}}
      />,
    )
    expect(screen.getByText('Modelo do cartão')).toBeInTheDocument()
    expect(screen.getAllByRole('radio')).toHaveLength(2)
    // A frase "Para: Ana." era a prévia do cartão sem modelo; agora é o 3D.
    expect(screen.queryByText('Para: Ana. Com carinho')).not.toBeInTheDocument()
  })

  it('com um modelo só, não pede escolha', () => {
    render(
      <CheckoutGiftCardSection
        labels={CHECKOUT_LABELS_FIXTURE}
        enabled
        price={500}
        message=""
        recipient=""
        templates={[template]}
        templateId="rosas-brancas"
        register={register}
        errors={{}}
      />,
    )
    expect(screen.queryByRole('radio')).not.toBeInTheDocument()
  })

  it('focar a mensagem vira o cartão para o verso; escolher modelo, para a frente', () => {
    const onFaceChange = vi.fn()
    render(
      <CheckoutGiftCardSection
        labels={CHECKOUT_LABELS_FIXTURE}
        enabled
        price={500}
        message=""
        recipient=""
        templates={templates}
        templateId="rosas-brancas"
        onFaceChange={onFaceChange}
        register={register}
        errors={{}}
      />,
    )
    fireEvent.focus(screen.getByLabelText('Mensagem'))
    expect(onFaceChange).toHaveBeenLastCalledWith('back')
    fireEvent.click(screen.getAllByRole('radio')[1])
    expect(onFaceChange).toHaveBeenLastCalledWith('front')
  })
})

describe('checkout support presentation', () => {
  const point = {
    id: 'point-1',
    name: 'Loja Centro',
    street: 'Rua A',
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

  it('shows only the selected pickup point details', () => {
    const { rerender } = render(
      <PickupDetails points={[point]} selectedId="missing" />,
    )
    expect(screen.queryByText('Loja Centro')).not.toBeInTheDocument()

    rerender(<PickupDetails points={[point]} selectedId="point-1" />)
    expect(screen.getByText('Loja Centro')).toBeInTheDocument()
    expect(screen.getByText(/Sala 2/)).toBeInTheDocument()
    expect(screen.getByText(/9h–18h/)).toBeInTheDocument()
  })

  it('mostra o rótulo normal nas duas superfícies quando ocioso', () => {
    render(<CheckoutActions loading={false} labels={CHECKOUT_LABELS_FIXTURE} />)
    const buttons = screen.getAllByRole('button', {
      name: /Revisar e gerar Pix/,
    })
    expect(buttons).toHaveLength(2)
    expect(buttons.every((button) => button.hasAttribute('disabled'))).toBe(
      false,
    )
    expect(screen.getByText('Nenhum cartão é solicitado')).toBeInTheDocument()
  })

  it('desabilita e ANUNCIA a espera nas duas superfícies ao enviar', () => {
    render(<CheckoutActions loading labels={CHECKOUT_LABELS_FIXTURE} />)
    /*
     * O nome acessível passa a ser o texto de espera: o rótulo original
     * continua no DOM apenas para segurar a largura do botão, com
     * `visibility:hidden` — que o tira da árvore de acessibilidade. Quem usa
     * leitor de tela ouve o que está acontecendo, e não um rótulo que virou
     * mentira no momento em que o botão parou de aceitar clique.
     */
    const buttons = screen.getAllByRole('button', { name: /Gerando o seu Pix/ })
    expect(buttons).toHaveLength(2)
    expect(buttons.every((button) => button.hasAttribute('disabled'))).toBe(
      true,
    )
    expect(screen.getAllByRole('status')).toHaveLength(2)
  })
})
