import { describe, expect, it, vi } from 'vitest'
import { adminFetch } from '@/lib/api/admin-fetch'
import { PlatformLoadError, loadErrorStatus, platformFetcher } from './platform-fetcher'

vi.mock('@/lib/api/admin-fetch', () => ({ adminFetch: vi.fn() }))

describe('platformFetcher', () => {
  it('returns the parsed admin response', async () => {
    vi.mocked(adminFetch).mockResolvedValue({ ok: true, json: vi.fn().mockResolvedValue({ tenants: [] }) } as unknown as Response)
    await expect(platformFetcher('/tenants')).resolves.toEqual({ tenants: [] })
    expect(adminFetch).toHaveBeenCalledWith('/tenants')
  })

  it('throws with the status instead of returning the error body as data', async () => {
    vi.mocked(adminFetch).mockResolvedValue({ ok: false, status: 401, json: vi.fn() } as unknown as Response)
    const error = await platformFetcher('/tenants').catch((e: unknown) => e)
    expect(error).toBeInstanceOf(PlatformLoadError)
    expect(loadErrorStatus(error)).toBe(401)
  })
})

describe('loadErrorStatus', () => {
  it('reads the status of API errors and falls back to 0', () => {
    expect(loadErrorStatus({ status: 503 })).toBe(503)
    expect(loadErrorStatus(new Error('rede'))).toBe(0)
  })
})
