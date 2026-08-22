import { screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { renderWithIntl } from '@/lib/i18n/test-utils'
import type { Order } from '@/types/order'
import type { ViewMode } from './view-mode'
import { OrderItem } from './order-item'

const ORDER = {
  id: 'order-1',
  customerName: 'Ana Souza',
  customerPhone: '11999998888',
  status: 'confirmado',
  paymentStatus: 'approved',
  deliveryMethod: 'entrega',
  deliveryDate: '2026-06-20',
  deliveryTimeWindow: 'manha',
  createdAt: '2026-06-18T14:30:00.000Z',
  total: 18990,
  items: [
    { productId: 'p1', name: 'Buquê de Rosas', quantity: 1, unitPrice: 18990 },
  ],
} as unknown as Order

/* `card` e `lista` renderizam blocos DIFERENTES: a janela de entrega e o
 * "sem data" só aparecem no card. Por isso o modo é parâmetro aqui. */
function renderItem(
  overrides: Partial<Order> = {},
  view: ViewMode = 'lista',
) {
  return renderWithIntl(
    <OrderItem
      order={{ ...ORDER, ...overrides }}
      view={view}
      expanded={false}
      onToggle={vi.fn()}
      onUpdateStatus={vi.fn()}
      onChanged={vi.fn()}
      productImages={{}}
    />,
  )
}

describe('OrderItem', () => {
  it('mostra o status e a próxima ação vindos do catálogo', () => {
    renderItem()

    expect(screen.getByText('Confirmado')).toBeInTheDocument()
    // confirmado → em_preparo, e o rótulo da ação vem de admin.orders.actions
    expect(
      screen.getByRole('button', { name: 'Marcar em preparo' }),
    ).toBeInTheDocument()
  })

  /*
   * REGRESSÃO: a janela de entrega era renderizada crua, então o lojista via
   * "manha" no lugar de "Manhã (8h–12h)". Só apareceu porque o enum passou
   * pelo catálogo — o valor persistido continua sendo `manha`.
   */
  it('traduz a janela de entrega em vez de mostrar o valor do enum', () => {
    const { container } = renderItem({}, 'card')

    expect(container.textContent).toContain('Manhã (8h–12h)')
    expect(container.textContent).not.toMatch(/·\s*manha/)
  })

  it('pluraliza a contagem de itens pelo ICU', () => {
    const { container } = renderItem()
    expect(container.textContent).toContain('1 item')

    const many = renderItem({
      items: Array.from({ length: 3 }, (_, i) => ({
        productId: `p${i}`,
        name: 'Item',
        quantity: 1,
        unitPrice: 100,
      })),
    } as Partial<Order>)
    expect(many.container.textContent).toContain('3 itens')
  })

  it('não deixa chave sem tradução na listagem', () => {
    const { container } = renderItem()

    expect(container.textContent).not.toMatch(/admin\.orders\./)
    expect(container.textContent).not.toMatch(/\borders\.status\./)
  })

  it('cai em "sem data" quando a entrega não tem data válida', () => {
    const { container } = renderItem(
      { deliveryDate: 'nao-e-data' } as Partial<Order>,
      'card',
    )

    expect(container.textContent).toContain('sem data')
  })
})
