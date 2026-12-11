import { describe, expect, it, vi } from 'vitest'

const deleted: string[] = []
vi.mock('next/headers', () => ({
  cookies: async () => ({ delete: (name: string) => { deleted.push(name) } }),
}))

describe('GET /admin/sessao-expirada', () => {
  it('apaga a sessão e o CSRF e manda para o login', async () => {
    const { GET } = await import('./route')
    const response = await GET()

    expect(response.status).toBe(303)
    expect(response.headers.get('location')).toBe('/admin/login')
    expect(deleted).toEqual(['flora_session', 'flora_admin_csrf'])
  })
})
