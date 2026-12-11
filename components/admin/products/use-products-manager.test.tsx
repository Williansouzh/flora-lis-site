import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import useSWR from 'swr'
import { adminFetch } from '@/lib/api/admin-fetch'
import type { PaginatedProductsResult } from '@/lib/repositories/product.repository.api'
import type { Product } from '@/types/product'
import type { ProductFormValues } from '@/lib/validations/product'
import { useProductsManager } from './use-products-manager'

vi.mock('swr', () => ({ default: vi.fn() }))
vi.mock('@/lib/api/admin-fetch', () => ({ adminFetch: vi.fn() }))
const fetchMock = vi.mocked(adminFetch)
const mutateListing = vi.fn(), mutateLowStock = vi.fn()
const item = { id: 'p1', name: 'Rosas' } as Product
const initial = { products: [item], total: 1, page: 1, limit: 20, pages: 3 } as PaginatedProductsResult
const values = { name: 'Rosas' } as ProductFormValues
const response = (ok: boolean, body: object = {}) => ({ ok, json: vi.fn().mockResolvedValue(body) }) as unknown as Response

describe('useProductsManager', () => {
  beforeEach(() => {
    fetchMock.mockReset(); mutateListing.mockReset(); mutateLowStock.mockReset()
    mutateListing.mockResolvedValue(undefined); mutateLowStock.mockResolvedValue(undefined)
    vi.mocked(useSWR).mockImplementation((key: unknown) => {
      if (String(key).includes('expiring')) return { data: { lots: [{ id: 'l1', productName: 'Rosas', quantity: 2, expiresAt: null }] }, mutate: vi.fn() } as never
      if (String(key).includes('low-count')) return { data: { count: 4 }, mutate: mutateLowStock } as never
      return { data: initial, mutate: mutateListing } as never
    })
  })

  it('exposes listing and operational summaries', () => {
    const { result } = renderHook(() => useProductsManager(initial))
    expect(result.current).toMatchObject({ products: [item], total: 1, pages: 3, lowStockCount: 4 })
    expect(result.current.expiringLots).toHaveLength(1)
  })

  it('debounces trimmed search and resets pagination', () => {
    vi.useFakeTimers()
    const { result } = renderHook(() => useProductsManager(initial))
    act(() => result.current.setPage(3)); act(() => result.current.setSearch('  lírios  '))
    act(() => vi.advanceTimersByTime(299))
    expect(vi.mocked(useSWR).mock.calls.some(([key]) => String(key).includes('search='))).toBe(false)
    act(() => vi.advanceTimersByTime(1))
    expect(result.current.page).toBe(1)
    expect(vi.mocked(useSWR)).toHaveBeenCalledWith(expect.stringContaining('search=l%C3%ADrios'), expect.anything(), expect.anything())
    vi.useRealTimers()
  })

  it('opens clean create and edit workflows', () => {
    const { result } = renderHook(() => useProductsManager(initial))
    act(() => result.current.openEdit(item)); expect(result.current).toMatchObject({ formOpen: true, editing: item })
    act(() => result.current.openCreate()); expect(result.current).toMatchObject({ formOpen: true, editing: null })
  })

  it('creates, closes and refreshes both counters', async () => {
    fetchMock.mockResolvedValue(response(true))
    const { result } = renderHook(() => useProductsManager(initial))
    act(() => result.current.openCreate())
    await act(() => result.current.submit(values))
    expect(fetchMock).toHaveBeenCalledWith('/api/products', expect.objectContaining({ method: 'POST', body: JSON.stringify(values) }))
    expect(result.current.formOpen).toBe(false)
    expect(mutateListing).toHaveBeenCalled(); expect(mutateLowStock).toHaveBeenCalled()
  })

  it('updates the selected product and surfaces retryable API failures', async () => {
    fetchMock.mockResolvedValueOnce(response(true)).mockResolvedValueOnce(response(false, { error: 'SKU duplicado.' }))
    const { result } = renderHook(() => useProductsManager(initial))
    act(() => result.current.openEdit(item)); await act(() => result.current.submit(values))
    expect(fetchMock).toHaveBeenCalledWith('/api/products/p1', expect.objectContaining({ method: 'PUT' }))
    act(() => result.current.openCreate()); await act(() => result.current.submit(values))
    expect(result.current.error).toBe('SKU duplicado.'); expect(result.current.submitting).toBe(false); expect(result.current.formOpen).toBe(true)
  })

  it('normalizes malformed and unexpected save failures', async () => {
    fetchMock.mockResolvedValueOnce({ ok: false, json: vi.fn().mockRejectedValue(new Error('bad')) } as unknown as Response)
      .mockRejectedValueOnce('offline')
    const first = renderHook(() => useProductsManager(initial)); await act(() => first.result.current.submit(values))
    expect(first.result.current.error).toBe('Erro ao salvar produto.')
    const second = renderHook(() => useProductsManager(initial)); await act(() => second.result.current.submit(values))
    expect(second.result.current.error).toBe('Erro inesperado.')
  })

  it('requires confirmation, reports delete errors and refreshes on success', async () => {
    const confirmMock = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValue(true)
    const { result } = renderHook(() => useProductsManager(initial))
    await act(() => result.current.remove(item)); expect(fetchMock).not.toHaveBeenCalled()
    fetchMock.mockResolvedValueOnce(response(false, { error: 'Produto em uso.' })).mockResolvedValueOnce(response(true))
    await act(() => result.current.remove(item)); expect(result.current.error).toBe('Produto em uso.')
    await act(() => result.current.remove(item));
    expect(fetchMock).toHaveBeenLastCalledWith('/api/products/p1', { method: 'DELETE' })
    expect(mutateListing).toHaveBeenCalled(); expect(mutateLowStock).toHaveBeenCalled()
    confirmMock.mockRestore()
  })

  it('devolve os campos inválidos que o servidor apontou, em vez de só "Dados inválidos."', async () => {
    fetchMock.mockResolvedValueOnce(response(false, {
      error: 'Dados inválidos.',
      issues: { formErrors: [], fieldErrors: { price: ['O preço deve ser maior que zero.'], sku: undefined } },
    }))
    const { result } = renderHook(() => useProductsManager(initial))
    let outcome: unknown
    await act(async () => { outcome = await result.current.submit(values) })
    expect(outcome).toEqual({ ok: false, fieldErrors: { price: ['O preço deve ser maior que zero.'] } })
    expect(result.current.error).toMatch(/campos precisam de ajuste/i)
  })

  it('devolve falha (sem erro de campo) quando o servidor recusa por regra de negócio', async () => {
    fetchMock.mockResolvedValueOnce(response(false, { error: 'Limite de produtos do plano atingido.' }))
    const { result } = renderHook(() => useProductsManager(initial))
    let outcome: unknown
    await act(async () => { outcome = await result.current.submit(values) })
    expect(outcome).toEqual({ ok: false })
    expect(result.current.error).toBe('Limite de produtos do plano atingido.')
  })
})
