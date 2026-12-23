import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { useAddressLookup } from './use-address-lookup'

describe('useAddressLookup', () => {
  it('aceita CEP único de cidade, que vem sem rua nem bairro', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ street: '', neighborhood: '', city: 'Lambari', state: 'MG' }),
    }))
    const onResolved = vi.fn()
    const { result } = renderHook(() => useAddressLookup(onResolved))
    await act(() => result.current.lookup('37480-000'))

    expect(result.current.error).toBeNull()
    expect(onResolved).toHaveBeenCalledWith({ street: '', neighborhood: '', city: 'Lambari', state: 'MG' })
  })

  it('depois de uma falha, repetir o mesmo CEP consulta de novo; depois do acerto, não', async () => {
    const fetchMock = vi.fn()
      .mockRejectedValueOnce(new Error('timeout'))
      .mockResolvedValue({ ok: true, json: () => Promise.resolve({ street: 'Rua A', neighborhood: 'Centro', city: 'Recife', state: 'PE' }) })
    vi.stubGlobal('fetch', fetchMock)
    const { result } = renderHook(() => useAddressLookup(vi.fn()))
    await act(() => result.current.lookup('50010000'))
    expect(result.current.error).toBe('Não foi possível consultar o CEP.')
    await act(() => result.current.lookup('50010000'))
    await act(() => result.current.lookup('50010000'))

    expect(result.current.error).toBeNull()
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
})
