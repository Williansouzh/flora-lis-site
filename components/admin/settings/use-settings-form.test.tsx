import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { adminFetch } from '@/lib/api/admin-fetch'
import type { AdminAppSettings } from '@/types/settings'
import { useSettingsForm } from './use-settings-form'

vi.mock('@/lib/api/admin-fetch', () => ({ adminFetch: vi.fn() }))
const fetchMock = vi.mocked(adminFetch)
const settings: AdminAppSettings = { giftCardPrice: 590, deliveryTimeCutoffHour: 16 }
const response = (ok: boolean, body: object = {}) => ({ ok, json: vi.fn().mockResolvedValue(body) }) as unknown as Response

describe('useSettingsForm', () => {
  beforeEach(() => fetchMock.mockReset())

  it('patches fields and blocks invalid data before the request', async () => {
    const { result } = renderHook(() => useSettingsForm(settings, vi.fn()))
    act(() => result.current.patch({ deliveryCutoff: '99' }))
    await act(() => result.current.save())
    expect(fetchMock).not.toHaveBeenCalled()
    expect(result.current.error).toMatch(/Hora de corte/)
  })

  it('persists, revalidates and clears transient credential state', async () => {
    const revalidate = vi.fn().mockResolvedValue(undefined)
    fetchMock.mockResolvedValue(response(true))
    const { result } = renderHook(() => useSettingsForm(settings, revalidate))
    act(() => result.current.patch({ mpToken: ' token ', removeMpToken: true }))
    await act(() => result.current.save())
    expect(fetchMock).toHaveBeenCalledWith('/api/admin/settings', expect.objectContaining({
      method: 'PUT', body: expect.stringContaining('"mercadoPagoAccessToken":"token"'),
    }))
    expect(revalidate).toHaveBeenCalledOnce()
    expect(result.current.form).toMatchObject({ mpToken: '', removeMpToken: false })
    expect(result.current.success).toBe(true)
  })

  it('surfaces an API error and keeps the form retryable', async () => {
    fetchMock.mockResolvedValue(response(false, { error: 'Configuração recusada.' }))
    const { result } = renderHook(() => useSettingsForm(settings, vi.fn()))
    await act(() => result.current.save())
    expect(result.current.error).toBe('Configuração recusada.')
    expect(result.current.saving).toBe(false)
  })

  it('uses safe errors for malformed responses and unexpected failures', async () => {
    fetchMock.mockResolvedValueOnce({ ok: false, json: vi.fn().mockRejectedValue(new Error('bad json')) } as unknown as Response)
    const first = renderHook(() => useSettingsForm(settings, vi.fn()))
    await act(() => first.result.current.save())
    expect(first.result.current.error).toBe('Erro ao salvar configuração.')
    fetchMock.mockRejectedValueOnce('offline')
    const second = renderHook(() => useSettingsForm(settings, vi.fn()))
    await act(() => second.result.current.save())
    expect(second.result.current.error).toBe('Erro inesperado.')
  })

  it('clears a previous success after a new edit', async () => {
    fetchMock.mockResolvedValue(response(true))
    const { result } = renderHook(() => useSettingsForm(settings, vi.fn().mockResolvedValue(undefined)))
    await act(() => result.current.save())
    act(() => result.current.patch({ alertEmails: 'new@flora.test' }))
    expect(result.current.success).toBe(false)
  })
})
