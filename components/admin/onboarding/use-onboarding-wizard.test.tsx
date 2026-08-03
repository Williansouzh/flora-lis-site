import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { adminFetch } from '@/lib/api/admin-fetch'
import { useOnboardingWizard } from './use-onboarding-wizard'

vi.mock('@/lib/api/admin-fetch', () => ({ adminFetch: vi.fn() }))

const fetchMock = vi.mocked(adminFetch)

function response(ok: boolean, body: object = {}) {
  return { ok, json: vi.fn().mockResolvedValue(body) } as unknown as Response
}

describe('useOnboardingWizard', () => {
  beforeEach(() => fetchMock.mockReset())

  it('initializes profile and updates dependent discovery state', () => {
    const { result } = renderHook(() => useOnboardingWizard({
      initialProfile: { personality: 'natural', occasions: ['presentes'], goal: 'venderEntregar' },
    }))

    expect(result.current.preset).toBe('botanico')
    expect(result.current.occasions.has('presentes')).toBe(true)
    act(() => result.current.choosePersonality('moderna'))
    expect(result.current.personality).toBe('moderna')
    expect(result.current.preset).toBe('moderno')
    act(() => result.current.toggleOccasion('presentes'))
    expect(result.current.occasions.has('presentes')).toBe(false)
  })

  it('generates copy from a normalized profile and preserves absent fields', async () => {
    fetchMock.mockResolvedValue(response(true, { heroTitle: 'Flores de Fortaleza' }))
    const { result } = renderHook(() => useOnboardingWizard({
      initialProfile: { personality: 'natural', occasions: ['presentes'], region: '  Fortaleza ' },
    }))
    const previousSubtitle = result.current.theme.heroSubtitle

    await act(() => result.current.generateCopy())

    expect(JSON.parse(fetchMock.mock.calls[0][1]?.body as string)).toMatchObject({
      personality: 'natural', occasions: ['presentes'], region: 'Fortaleza',
    })
    expect(result.current.theme.heroTitle).toBe('Flores de Fortaleza')
    expect(result.current.theme.heroSubtitle).toBe(previousSubtitle)
    expect(result.current.generatingCopy).toBe(false)
  })

  it('exposes copy generation failures and clears loading', async () => {
    fetchMock.mockResolvedValue(response(false, { error: 'IA indisponível.' }))
    const { result } = renderHook(() => useOnboardingWizard({}))
    await act(() => result.current.generateCopy())
    expect(result.current.error).toBe('IA indisponível.')
    expect(result.current.generatingCopy).toBe(false)
  })

  it('persists settings before tenant completion and redirects', async () => {
    const navigate = vi.fn()
    fetchMock.mockResolvedValueOnce(response(true)).mockResolvedValueOnce(response(true))
    const { result } = renderHook(() => useOnboardingWizard({ navigate }))
    act(() => {
      result.current.setRegion('  Ceará  ')
      result.current.setWhatsapp(' 85999999999 ')
      result.current.choosePersonality('vibrante')
    })

    await act(() => result.current.finish())

    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      '/api/admin/settings', '/api/admin/tenant',
    ])
    expect(JSON.parse(fetchMock.mock.calls[0][1]?.body as string)).toMatchObject({
      theme: { footerAddress: 'Ceará' }, whatsappNumber: '85999999999',
    })
    expect(navigate).toHaveBeenCalledWith('/admin/dashboard')
  })

  it('stops before tenant completion when settings persistence fails', async () => {
    fetchMock.mockResolvedValue(response(false, { error: 'Tema inválido.' }))
    const { result } = renderHook(() => useOnboardingWizard({ navigate: vi.fn() }))
    await act(() => result.current.finish())
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(result.current.error).toBe('Tema inválido.')
    expect(result.current.saving).toBe(false)
  })

  it('supports skip success and a retryable skip failure', async () => {
    const navigate = vi.fn()
    fetchMock.mockResolvedValueOnce(response(false)).mockResolvedValueOnce(response(true))
    const { result } = renderHook(() => useOnboardingWizard({ navigate }))

    await act(() => result.current.skip())
    expect(result.current.error).toBe('Não foi possível pular agora.')
    expect(result.current.saving).toBe(false)
    await act(() => result.current.skip())
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/admin/dashboard'))
  })
})
