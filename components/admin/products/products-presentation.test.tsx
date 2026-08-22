import {fireEvent, screen} from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { Product } from '@/types/product'
import { ProductAlerts } from './product-alerts'
import { ProductsTable } from './products-table'
import { renderWithIntl } from '@/lib/i18n/test-utils'

const product = (patch: Partial<Product> = {}): Product => ({
  id: 'p1', slug: 'rosas', name: 'Rosas', shortDescription: '', description: '', category: 'buques',
  price: 10000, cost: 5000, images: [], stock: 0, isActive: true, isFeatured: false,
  createdAt: '', updatedAt: '', ...patch,
})

describe('ProductAlerts', () => {
  it('summarizes global low stock and expiring lots', () => {
    renderWithIntl(<ProductAlerts lowStockCount={2} expiringLots={[
      { id: '1', productName: 'Rosas', quantity: 2, expiresAt: null },
      { id: '2', productName: 'Lírios', quantity: 3, expiresAt: null },
    ]} />)
    expect(screen.getByText(/2 produtos/)).toBeInTheDocument()
    expect(screen.getByText(/5 unidades em 2 lotes/)).toHaveTextContent('Rosas, Lírios.')
  })

  it('hides empty alerts and truncates long product lists', () => {
    const { rerender } = renderWithIntl(<ProductAlerts lowStockCount={0} expiringLots={[]} />)
    expect(screen.queryByText(/estoque baixo/)).not.toBeInTheDocument()
    rerender(<ProductAlerts lowStockCount={0} expiringLots={['A', 'B', 'C', 'D'].map((name, index) => ({
      id: String(index), productName: name, quantity: 1, expiresAt: null,
    }))} />)
    expect(screen.getByText(/A, B, C…/)).toBeInTheDocument()
  })
})

describe('ProductsTable', () => {
  it('renders financial, inventory and activation signals', () => {
    renderWithIntl(<ProductsTable products={[product()]} onStock={vi.fn()} onEdit={vi.fn()} onDelete={vi.fn()} />)
    expect(screen.getByText('Buquês')).toBeInTheDocument()
    expect(screen.getByText('R$ 100,00')).toBeInTheDocument()
    expect(screen.getByText('50%')).toHaveAttribute('title', expect.stringContaining('saudável'))
    expect(screen.getByText('Esgotado')).toBeInTheDocument()
    expect(screen.getByText('Ativo')).toBeInTheDocument()
  })

  it('uses discount price, custom threshold and missing-cost explanation', () => {
    renderWithIntl(<ProductsTable products={[product({ stock: 2, lowStockThreshold: 1, discountPrice: 9000, cost: null, isActive: false })]}
      onStock={vi.fn()} onEdit={vi.fn()} onDelete={vi.fn()} />)
    expect(screen.getByText('R$ 90,00')).toBeInTheDocument()
    expect(screen.getByTitle(/Sem custo cadastrado/)).toHaveTextContent('—')
    expect(screen.queryByText('Baixo')).not.toBeInTheDocument()
    expect(screen.getByText('Inativo')).toBeInTheDocument()
  })

  it('delegates all row actions with the selected product', () => {
    const onStock = vi.fn(), onEdit = vi.fn(), onDelete = vi.fn(), item = product()
    renderWithIntl(<ProductsTable products={[item]} onStock={onStock} onEdit={onEdit} onDelete={onDelete} />)
    fireEvent.click(screen.getByRole('button', { name: 'Gerenciar estoque de Rosas' }))
    fireEvent.click(screen.getByRole('button', { name: 'Editar Rosas' }))
    fireEvent.click(screen.getByRole('button', { name: 'Excluir Rosas' }))
    expect(onStock).toHaveBeenCalledWith(item); expect(onEdit).toHaveBeenCalledWith(item); expect(onDelete).toHaveBeenCalledWith(item)
  })
})
