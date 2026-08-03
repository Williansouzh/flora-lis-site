import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { adminFetch } from '@/lib/api/admin-fetch'
import { CAMPAIGN_TEMPLATES, type Campaign } from '@/types/campaign'
import { useCampaignForm } from './use-campaign-form'

vi.mock('@/lib/api/admin-fetch', () => ({ adminFetch: vi.fn() }))
const fetchMock = vi.mocked(adminFetch)
const response = (ok: boolean, body: object = {}) => ({ ok, json: vi.fn().mockResolvedValue(body) }) as unknown as Response
const campaign: Campaign = {
  id: 'c1', name: 'Natal', slug: 'natal', published: true,
  startsAt: '2026-12-01T10:00:00.000Z', endsAt: '2026-12-25T10:00:00.000Z',
  heroTitle: 'Natal', heroSubtitle: 'Flores', heroImage: '', ctaLabel: 'Comprar',
  ctaHref: '/produtos', accentColor: '#123456', announcementText: 'Chegou',
  showCountdown: true, collectionTitle: 'Presentes', productIds: ['p1'],
  state: 'scheduled', isActiveNow: false,
}

describe('useCampaignForm', () => {
  beforeEach(() => fetchMock.mockReset())

  it('patches fields and applies a template', () => {
    const { result } = renderHook(() => useCampaignForm(null, vi.fn()))
    act(() => result.current.patch({ name: 'Minha campanha' }))
    act(() => result.current.applyTemplate(CAMPAIGN_TEMPLATES[0]))
    expect(result.current.form.name).toBe('Minha campanha')
    expect(result.current.form.heroTitle).toBe(CAMPAIGN_TEMPLATES[0].heroTitle)
  })

  it('blocks AI without a useful name and merges generated copy', async () => {
    const { result } = renderHook(() => useCampaignForm(null, vi.fn()))
    await act(() => result.current.generateCopy())
    expect(fetchMock).not.toHaveBeenCalled()
    expect(result.current.error).toMatch(/nome/)
    act(() => result.current.patch({ name: ' Natal ', heroSubtitle: 'Original' }))
    fetchMock.mockResolvedValue(response(true, { heroTitle: 'Natal florido' }))
    await act(() => result.current.generateCopy())
    expect(result.current.form.heroTitle).toBe('Natal florido')
    expect(result.current.form.heroSubtitle).toBe('Original')
  })

  it('surfaces AI errors and clears progress', async () => {
    fetchMock.mockResolvedValue(response(false, { error: 'IA indisponível.' }))
    const { result } = renderHook(() => useCampaignForm(campaign, vi.fn()))
    await act(() => result.current.generateCopy())
    expect(result.current.error).toBe('IA indisponível.')
    expect(result.current.generating).toBe(false)
  })

  it('validates locally then creates and publishes the returned campaign', async () => {
    const onSaved = vi.fn()
    const { result } = renderHook(() => useCampaignForm(null, onSaved))
    await act(() => result.current.save())
    expect(fetchMock).not.toHaveBeenCalled()
    act(() => result.current.patch({ name: 'Natal', startsAt: '2026-12-01T10:00', endsAt: '2026-12-25T10:00' }))
    fetchMock.mockResolvedValue(response(true, { campaign }))
    await act(() => result.current.save())
    expect(fetchMock).toHaveBeenCalledWith('/api/admin/campaigns', expect.objectContaining({ method: 'POST' }))
    expect(onSaved).toHaveBeenCalledWith(campaign)
  })

  it('uses PUT for editing and keeps a failed save retryable', async () => {
    fetchMock.mockResolvedValue(response(false, { error: 'Conflito de slug.' }))
    const { result } = renderHook(() => useCampaignForm(campaign, vi.fn()))
    await act(() => result.current.save())
    expect(fetchMock).toHaveBeenCalledWith('/api/admin/campaigns/c1', expect.objectContaining({ method: 'PUT' }))
    expect(result.current.error).toBe('Conflito de slug.')
    expect(result.current.saving).toBe(false)
  })
})
