import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const fetchMock = vi.fn()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
  vi.stubEnv('DOTNET_API_URL', 'http://api.internal/api/v1')
})

afterEach(() => {
  fetchMock.mockReset()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

async function call(query: string) {
  const { GET } = await import('./route')
  return GET(new Request(`https://floruna.com.br/api/v1/shipping/oauth/callback${query}`))
}

describe('GET /api/v1/shipping/oauth/callback', () => {
  it('repassa code e state para a API e devolve o redirecionamento ao painel da loja', async () => {
    fetchMock.mockResolvedValue(
      new Response(null, { status: 302, headers: { location: 'https://loja.floruna.com.br/admin/frete?melhorenvio=connected' } }),
    )

    const response = await call('?code=abc&state=v1%3Axyz')

    const [url, init] = fetchMock.mock.calls[0] as [URL, RequestInit]
    expect(url.toString()).toBe('http://api.internal/api/v1/shipping/oauth/callback?code=abc&state=v1%3Axyz')
    expect(init.redirect).toBe('manual')
    expect(response.status).toBe(302)
    expect(response.headers.get('location')).toBe('https://loja.floruna.com.br/admin/frete?melhorenvio=connected')
  })

  it('sem a API .NET configurada responde 503, sem chamar ninguém', async () => {
    vi.stubEnv('DOTNET_API_URL', '')
    const response = await call('?code=abc&state=x')
    expect(response.status).toBe(503)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('resposta da API que não é redirecionamento vira 502', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ error: 'x' }), { status: 400 }))
    expect((await call('?code=abc&state=x')).status).toBe(502)
  })

  it('falha de rede vira 502', async () => {
    fetchMock.mockRejectedValue(new Error('conexão recusada'))
    expect((await call('?code=abc&state=x')).status).toBe(502)
  })
})
