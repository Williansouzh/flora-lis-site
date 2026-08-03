import { act, renderHook, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { UseFormSetValue } from 'react-hook-form'
import type { CheckoutFormValues } from '@/lib/validations/checkout'
import { useCepLookup } from './use-cep-lookup'

describe('useCepLookup', () => {
  it('ignora CEP incompleto e deduplica consultas do mesmo CEP', async () => {
    const fetchMock = vi.fn().mockImplementation((url: string) => Promise.resolve({
      ok: true,
      json: () => Promise.resolve(url.includes('delivery-zones')
        ? { fee: 1000, zoneName: 'Centro' }
        : { street: 'Rua A', neighborhood: 'Centro', city: 'Recife', state: 'PE' }),
    }))
    vi.stubGlobal('fetch', fetchMock)
    const setValue = vi.fn() as unknown as UseFormSetValue<CheckoutFormValues>
    const { result } = renderHook(() => useCepLookup(setValue))

    await act(() => result.current.lookupCep('123'))
    expect(fetchMock).not.toHaveBeenCalled()
    await act(() => result.current.lookupCep('50.010-000'))
    await waitFor(() => expect(result.current.zoneQuote?.fee).toBe(1000))
    await act(() => result.current.lookupCep('50010000'))

    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(setValue).toHaveBeenCalledWith('address.city', 'Recife')
    expect(setValue).toHaveBeenCalledWith('address.state', 'PE')
  })

  it('mantém a cotação best-effort independente de erro no endereço', async () => {
    vi.stubGlobal('fetch', vi.fn().mockImplementation((url: string) => {
      if (url.includes('delivery-zones')) return Promise.reject(new Error('timeout'))
      return Promise.resolve({ ok: false, json: () => Promise.resolve({ error: 'CEP não encontrado.' }) })
    }))
    const setValue = vi.fn() as unknown as UseFormSetValue<CheckoutFormValues>
    const { result } = renderHook(() => useCepLookup(setValue))
    await act(() => result.current.lookupCep('50010000'))

    expect(result.current.cepLoading).toBe(false)
    expect(result.current.cepError).toBe('CEP não encontrado.')
    expect(result.current.zoneQuote).toBeNull()
    expect(setValue).not.toHaveBeenCalled()
  })
})
