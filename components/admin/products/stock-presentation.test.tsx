import {fireEvent, screen} from '@testing-library/react'
import { renderWithIntl } from '@/lib/i18n/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { INITIAL_STOCK_FORM, type StockLot, type StockMovement } from './stock-model'
import { ExpiryBadge, StockHistory } from './stock-history'
import { StockOperationForm } from './stock-operation-form'

describe('StockOperationForm', () => {
  it('patches restock fields and submits', () => {
    const patch = vi.fn(), onSubmit = vi.fn().mockResolvedValue(undefined)
    renderWithIntl(<StockOperationForm form={INITIAL_STOCK_FORM} patch={patch} submitting={false} error={null} onSubmit={onSubmit} />)
    fireEvent.change(screen.getByLabelText('Quantidade'), { target: { value: '10' } })
    fireEvent.change(screen.getByLabelText('Validade do lote'), { target: { value: '2026-08-20' } })
    fireEvent.change(screen.getByLabelText('Custo unit. (centavos)'), { target: { value: '1500' } })
    fireEvent.submit(screen.getByRole('button', { name: 'Registrar' }).closest('form')!)
    expect(patch).toHaveBeenCalledWith({ amount: '10' }); expect(patch).toHaveBeenCalledWith({ cost: '1500' }); expect(onSubmit).toHaveBeenCalled()
  })

  it('switches adjustment/loss affordances and reports errors', () => {
    const { rerender } = renderWithIntl(<StockOperationForm form={{ ...INITIAL_STOCK_FORM, action: 'adjust' }} patch={vi.fn()}
      submitting={false} error="Inválido" onSubmit={vi.fn()} />)
    expect(screen.getByLabelText('Variação (±)')).toHaveAttribute('placeholder', 'ex: -2')
    expect(screen.queryByLabelText('Validade do lote')).not.toBeInTheDocument(); expect(screen.getByRole('alert')).toHaveTextContent('Inválido')
    rerender(<StockOperationForm form={{ ...INITIAL_STOCK_FORM, action: 'loss' }} patch={vi.fn()} submitting onSubmit={vi.fn()} error={null} />)
    expect(screen.getByLabelText('Observação (opcional)')).toHaveAttribute('placeholder', 'Flores murchas')
    expect(screen.getByRole('button', { name: 'Registrar' })).toBeDisabled()
  })
})

describe('stock history', () => {
  afterEach(() => vi.useRealTimers())
  it.each([[null, 'Sem validade'], ['2026-08-02T00:00:00.000Z', 'Vencido'],
    ['2026-08-05T00:00:00.000Z', 'Vence em 2d'], ['2026-08-10T00:00:00.000Z', 'Vence em 7d']])(
    'labels expiry %s', (expiresAt, label) => {
      vi.useFakeTimers(); vi.setSystemTime(new Date('2026-08-03T00:00:00.000Z'))
      renderWithIntl(<ExpiryBadge expiresAt={expiresAt} />); expect(screen.getByText(label)).toBeInTheDocument()
    },
  )

  it('renders only active lots and complete signed movement history', () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date('2026-08-03T00:00:00.000Z'))
    const lots: StockLot[] = [
      { id: 'l1', quantity: 3, initialQuantity: 5, expiresAt: '2026-08-10T00:00:00.000Z', cost: 1200, note: '', by: '', createdAt: '' },
      { id: 'l2', quantity: 0, initialQuantity: 2, expiresAt: null, cost: null, note: '', by: '', createdAt: '' },
    ]
    const movements: StockMovement[] = [
      { id: 'm1', type: 'entrada', delta: 5, resultingStock: 5, note: 'Compra', by: 'Ana', createdAt: '2026-08-03T10:00:00.000Z' },
      { id: 'm2', type: 'perda', delta: -2, resultingStock: 3, note: '', by: 'Bia', createdAt: '2026-08-03T11:00:00.000Z' },
    ]
    renderWithIntl(<StockHistory lots={lots} movements={movements} isLoading={false} />)
    expect(screen.getByText('3 un.')).toBeInTheDocument(); expect(screen.queryByText('2 un.')).not.toBeInTheDocument()
    expect(screen.getByText('+5')).toBeInTheDocument(); expect(screen.getByText('-2')).toHaveClass('text-destructive')
    expect(screen.getByText('Compra')).toBeInTheDocument(); expect(screen.getByText('Ana')).toBeInTheDocument()
  })

  it('renders loading and empty states', () => {
    const { rerender } = renderWithIntl(<StockHistory lots={[]} movements={[]} isLoading />)
    expect(screen.getAllByText('Carregando…')).toHaveLength(2)
    rerender(<StockHistory lots={[]} movements={[]} isLoading={false} />)
    expect(screen.getByText(/Nenhum lote ativo/)).toBeInTheDocument(); expect(screen.getByText('Nenhuma movimentação ainda.')).toBeInTheDocument()
  })
})
