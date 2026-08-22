import {fireEvent, screen} from '@testing-library/react'
import { renderWithIntl } from '@/lib/i18n/test-utils'
import { describe, expect, it, vi } from 'vitest'
import type { Product } from '@/types/product'
import { ProductPicker, ToggleRow } from './campaign-controls'

const product = (id: string, name: string, isActive = true) => ({
  id, name, isActive, slug: id, shortDescription: '', description: '', category: 'presentes',
  price: 1000, images: [], stock: 1, isFeatured: false, createdAt: '', updatedAt: '',
}) as Product

describe('campaign controls', () => {
  it('toggles accessible boolean state', () => {
    const onChange = vi.fn()
    renderWithIntl(<ToggleRow label="Publicar" checked={false} onChange={onChange} />)
    fireEvent.click(screen.getByRole('switch', { name: 'Publicar' }))
    expect(onChange).toHaveBeenCalledWith(true)
  })

  it('filters, adds and removes products while exposing empty state', () => {
    const onChange = vi.fn()
    const products = [product('p1', 'Rosas'), product('p2', 'Lírios', false)]
    const { rerender } = renderWithIntl(<ProductPicker products={products} selected={['p1']} onChange={onChange} />)
    fireEvent.click(screen.getByRole('button', { name: /Rosas/ }))
    expect(onChange).toHaveBeenCalledWith([])
    fireEvent.click(screen.getByRole('button', { name: /Lírios/ }))
    expect(onChange).toHaveBeenCalledWith(['p1', 'p2'])
    expect(screen.getByText('inativo')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Buscar produto'), { target: { value: 'inexistente' } })
    expect(screen.getByText('Nenhum produto encontrado.')).toBeInTheDocument()
    rerender(<ProductPicker products={products} selected={[]} onChange={onChange} />)
  })
})
