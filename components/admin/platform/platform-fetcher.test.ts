import { describe, expect, it, vi } from 'vitest'
import { adminFetch } from '@/lib/api/admin-fetch'
import { platformFetcher } from './platform-fetcher'

vi.mock('@/lib/api/admin-fetch', () => ({ adminFetch: vi.fn() }))

describe('platformFetcher', () => {
  it('returns the parsed admin response', async () => {
    vi.mocked(adminFetch).mockResolvedValue({ json: vi.fn().mockResolvedValue({ tenants: [] }) } as unknown as Response)
    await expect(platformFetcher('/tenants')).resolves.toEqual({ tenants: [] })
    expect(adminFetch).toHaveBeenCalledWith('/tenants')
  })
})
