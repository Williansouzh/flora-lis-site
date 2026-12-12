import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import messages from '@/messages/pt-BR/custom-order.json'
import type { CustomOrderLabels } from '@/lib/i18n/server-labels'
import type { BouquetState } from '@/components/site/bouquet-3d/scene'
import { CustomOrderForm } from './custom-order-form'

// A cena WebGL não roda no jsdom: o stub expõe o estado que a prévia receberia.
vi.mock('@/components/site/bouquet-3d/bouquet-preview-lazy', () => ({
  BouquetPreviewLazy: ({ state }: { state: BouquetState }) => (
    <output data-testid="preview">{JSON.stringify(state)}</output>
  ),
}))

const labels = messages as unknown as CustomOrderLabels
const preview = () =>
  JSON.parse(screen.getByTestId('preview').textContent ?? '{}') as BouquetState

afterEach(() => vi.unstubAllGlobals())

describe('CustomOrderForm', () => {
  it('mostra uma cesta média antes de qualquer escolha', () => {
    render(<CustomOrderForm labels={labels} />)
    expect(preview()).toMatchObject({
      container: 'cesta_vime',
      size: 'medio',
      flowers: [],
      ribbon: null,
    })
  })

  it('leva recipiente, tamanho, flores e mensagem para a prévia', () => {
    render(<CustomOrderForm labels={labels} />)
    fireEvent.click(screen.getByLabelText('Vaso'))
    fireEvent.click(screen.getByLabelText('Grande'))
    fireEvent.click(screen.getByRole('button', { name: 'Orquídeas' }))
    fireEvent.click(
      screen.getByRole('button', { name: 'Sem preferência — surpreenda' }),
    )
    fireEvent.change(screen.getByLabelText('Mensagem do cartão (opcional)'), {
      target: { value: 'Parabéns!' },
    })

    expect(preview()).toMatchObject({
      container: 'vaso',
      size: 'grande',
      // "sem preferência" é pedido, não flor: não aparece na prévia
      flowers: ['orquideas'],
      cardMessage: 'Parabéns!',
    })
  })

  it('a cor de fita preenche o campo livre e pinta o laço', () => {
    render(<CustomOrderForm labels={labels} />)
    const field = screen.getByLabelText('Fita/laço (opcional)')
    const chip = screen.getByRole('button', { name: 'Dourada' })

    fireEvent.click(chip)
    expect(field).toHaveValue('Dourada')
    expect(chip).toHaveAttribute('aria-pressed', 'true')
    expect(preview().ribbon).toBe('#c4a06a')

    // texto livre: laço na cor padrão
    fireEvent.change(field, { target: { value: 'juta' } })
    expect(preview().ribbon).toBe('#5c1a2a')

    fireEvent.click(screen.getByRole('button', { name: 'Dourada' }))
    fireEvent.click(screen.getByRole('button', { name: 'Dourada' }))
    expect(field).toHaveValue('')
    expect(preview().ribbon).toBeNull()
  })

  it('envia a escolha feita nos chips', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ data: { id: '1' } }),
    })
    vi.stubGlobal('fetch', fetchMock)
    render(<CustomOrderForm labels={labels} />)

    fireEvent.change(screen.getByLabelText('Seu nome'), {
      target: { value: 'Ana Souza' },
    })
    fireEvent.change(screen.getByLabelText('WhatsApp/telefone'), {
      target: { value: '(11) 99999-0000' },
    })
    fireEvent.click(screen.getByLabelText('Caixa'))
    fireEvent.click(screen.getByLabelText('Pequena'))
    fireEvent.click(screen.getByRole('button', { name: 'Vinho' }))
    fireEvent.click(screen.getByRole('button', { name: 'Pedir orçamento' }))

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
    const body = JSON.parse(fetchMock.mock.calls[0][1].body as string)
    expect(body).toMatchObject({
      containerType: 'caixa',
      size: 'pequeno',
      ribbon: 'Vinho',
    })
    expect(await screen.findByText(labels.form.success)).toBeInTheDocument()
  })

  it('sem recipiente nem tamanho, não envia e aponta os dois', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    render(<CustomOrderForm labels={labels} />)
    fireEvent.click(screen.getByRole('button', { name: 'Pedir orçamento' }))

    expect(await screen.findByText('Escolha um tamanho.')).toBeInTheDocument()
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
