import { describe, expect, it, vi } from 'vitest'

vi.mock('next/headers', () => ({ cookies: vi.fn() }))
vi.mock('@/lib/api/client', () => ({
  apiFetch: vi.fn(),
  ApiError: class ApiError extends Error {
    status = 401
  },
}))

import { GET, POST } from './route'

function post(body: unknown) {
  return POST(
    new Request('https://loja.floruna.com.br/admin/primeiro-acesso', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }) as never,
  )
}

describe('/admin/primeiro-acesso', () => {
  it('recusa código fora do formato sem chamar a API', async () => {
    const { apiFetch } = await import('@/lib/api/client')
    const res = await post({ code: 'curto' })
    expect(res.status).toBe(400)
    expect(apiFetch).not.toHaveBeenCalled()
  })

  it('a página lê o código do fragmento e nunca o põe em cache', async () => {
    const res = await GET(
      new Request('https://loja.floruna.com.br/admin/primeiro-acesso', {
        headers: { 'x-nonce': 'abc' },
      }) as never,
    )
    const html = await res.text()
    expect(res.headers.get('cache-control')).toMatch(/no-store/)
    expect(html).toContain('location.hash')
    expect(html).toContain("'/admin/comecar'")
  })
})
