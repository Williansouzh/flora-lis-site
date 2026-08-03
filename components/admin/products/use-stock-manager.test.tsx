import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import useSWR from 'swr'
import { adminFetch } from '@/lib/api/admin-fetch'
import type { Product } from '@/types/product'
import { useStockManager } from './use-stock-manager'

vi.mock('swr', () => ({ default: vi.fn() }))
vi.mock('@/lib/api/admin-fetch', () => ({ adminFetch: vi.fn() }))
const fetchMock = vi.mocked(adminFetch), mutate = vi.fn()
const product = { id: 'p1', stock: 4 } as Product
const response = (ok: boolean, body: object = {}) => ({ ok, json: vi.fn().mockResolvedValue(body) }) as unknown as Response

describe('useStockManager', () => {
  beforeEach(() => {
    fetchMock.mockReset(); mutate.mockReset(); mutate.mockResolvedValue(undefined)
    vi.mocked(useSWR).mockReturnValue({ data: { movements: [{ id: 'm1' }], lots: [{ id: 'l1' }] }, mutate, isLoading: false } as never)
  })

  it('loads the product ledger and patches local form state', () => {
    const { result } = renderHook(() => useStockManager(product, vi.fn()))
    expect(vi.mocked(useSWR)).toHaveBeenCalledWith('/api/stock/p1', expect.any(Function))
    expect(result.current.movements).toHaveLength(1); expect(result.current.lots).toHaveLength(1)
    act(() => result.current.patch({ action: 'loss', amount: '2' }))
    expect(result.current.form).toMatchObject({ action: 'loss', amount: '2' })
  })

  it('validates locally before requesting', async () => {
    const { result } = renderHook(() => useStockManager(product, vi.fn()))
    await act(() => result.current.submit())
    expect(fetchMock).not.toHaveBeenCalled(); expect(result.current.error).toMatch(/quantidade inteira positiva/)
  })

  it('persists, updates stock, clears fields and refreshes the ledger', async () => {
    const onChanged = vi.fn(); fetchMock.mockResolvedValue(response(true, { product: { stock: 14 } }))
    const { result } = renderHook(() => useStockManager(product, onChanged))
    act(() => result.current.patch({ amount: '10', note: 'Fornecedor', cost: '1200' }))
    await act(() => result.current.submit())
    expect(fetchMock).toHaveBeenCalledWith('/api/stock/p1', expect.objectContaining({
      method: 'POST', body: expect.stringContaining('"cost":1200'),
    }))
    expect(result.current.stock).toBe(14); expect(result.current.form).toMatchObject({ amount: '', note: '', action: 'restock' })
    expect(mutate).toHaveBeenCalled(); expect(onChanged).toHaveBeenCalled()
  })

  it('preserves selected action and current stock when API omits stock', async () => {
    fetchMock.mockResolvedValue(response(true))
    const { result } = renderHook(() => useStockManager(product, vi.fn()))
    act(() => result.current.patch({ action: 'adjust', amount: '-1' })); await act(() => result.current.submit())
    expect(result.current.stock).toBe(4); expect(result.current.form.action).toBe('adjust')
  })

  it('surfaces API, malformed-body and connection failures', async () => {
    fetchMock.mockResolvedValueOnce(response(false, { error: 'Estoque insuficiente.' }))
      .mockResolvedValueOnce({ ok: false, json: vi.fn().mockRejectedValue(new Error('bad')) } as unknown as Response)
      .mockRejectedValueOnce(new Error('offline'))
    const { result } = renderHook(() => useStockManager(product, vi.fn()))
    act(() => result.current.patch({ action: 'loss', amount: '8' })); await act(() => result.current.submit())
    expect(result.current.error).toBe('Estoque insuficiente.')
    await act(() => result.current.submit()); expect(result.current.error).toBe('Erro ao atualizar estoque.')
    await act(() => result.current.submit()); expect(result.current.error).toBe('Erro de conexão. Tente novamente.')
    expect(result.current.submitting).toBe(false)
  })
})
