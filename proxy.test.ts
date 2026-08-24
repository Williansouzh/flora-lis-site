import { NextRequest } from 'next/server'
import { describe, expect, it, vi } from 'vitest'
import { LOCALE_COOKIE, LOCALE_HEADER } from '@/lib/i18n/resolve-locale'
import { proxy } from './proxy'

/*
 * A guarda do /admin verifica JWT com `jose`. Nada aqui testa sessão — o que
 * importa é o prefixo de idioma —, então a verificação vira "sem sessão".
 */
vi.mock('@/lib/services/session', async () => {
  const actual = await vi.importActual<typeof import('@/lib/services/session')>(
    '@/lib/services/session',
  )
  return { ...actual, verifySession: async () => null }
})

function request(
  path: string,
  init: { host?: string; cookie?: string; acceptLanguage?: string } = {},
) {
  const headers = new Headers({ host: init.host ?? 'flora-lis.localhost:3000' })
  if (init.acceptLanguage) headers.set('accept-language', init.acceptLanguage)
  if (init.cookie) headers.set('cookie', init.cookie)
  return new NextRequest(`http://${headers.get('host')}${path}`, { headers })
}

/** O locale que o proxy entregou às camadas de baixo. */
function resolvedLocale(response: Response): string | null {
  return (
    response.headers.get('x-middleware-request-' + LOCALE_HEADER) ??
    response.headers.get(LOCALE_HEADER)
  )
}

describe('prefixo de idioma na vitrine', () => {
  it('reescreve /en/produtos para a rota real', async () => {
    const response = await proxy(request('/en/produtos'))
    const rewrite = response.headers.get('x-middleware-rewrite')

    expect(rewrite).toBeTruthy()
    expect(new URL(rewrite as string).pathname).toBe('/produtos')
  })

  it('resolve o idioma a partir do prefixo', async () => {
    const response = await proxy(request('/es/produtos'))
    expect(resolvedLocale(response)).toBe('es-419')
  })

  it('a raiz de um idioma vira a home', async () => {
    const response = await proxy(request('/en'))
    const rewrite = response.headers.get('x-middleware-rewrite')
    expect(new URL(rewrite as string).pathname).toBe('/')
  })

  /*
   * O ponto do prefixo: um link compartilhado abre no idioma que ele diz, e
   * não no de quem clicou. Sem isso, `/es/produtos` mandado a um cliente
   * argentino abriria em português no navegador dele.
   */
  it('o prefixo vence o cookie e o Accept-Language', async () => {
    const response = await proxy(
      request('/es/produtos', {
        cookie: `${LOCALE_COOKIE}=en-US`,
        acceptLanguage: 'pt-BR,pt;q=0.9',
      }),
    )
    expect(resolvedLocale(response)).toBe('es-419')
  })

  it('sem prefixo, o cookie ainda decide', async () => {
    const response = await proxy(
      request('/produtos', { cookie: `${LOCALE_COOKIE}=en-US` }),
    )
    expect(resolvedLocale(response)).toBe('en-US')
    expect(response.headers.get('x-middleware-rewrite')).toBeNull()
  })

  it('sem prefixo e sem cookie, cai no Accept-Language', async () => {
    const response = await proxy(
      request('/produtos', { acceptLanguage: 'es-AR,es;q=0.9' }),
    )
    expect(resolvedLocale(response)).toBe('es-419')
  })

  /*
   * `/eventos` começa com as mesmas letras de um segmento de idioma. O
   * segmento INTEIRO é que conta — senão a rota de eventos viraria uma home em
   * inglês.
   */
  it('não confunde uma rota que começa parecido com um idioma', async () => {
    const response = await proxy(request('/eventos'))
    expect(response.headers.get('x-middleware-rewrite')).toBeNull()
    expect(resolvedLocale(response)).toBe('pt-BR')
  })
})

describe('caminhos que não são prefixados', () => {
  /*
   * O idioma do painel é da CONTA, não da URL. Um `/en/admin/...` seria uma
   * segunda forma de dizer a mesma coisa — e a primeira a sair de sincronia.
   */
  it('/en/admin redireciona para a forma canônica do painel', async () => {
    const response = await proxy(request('/en/admin/pedidos'))

    expect(response.status).toBe(308)
    const location = new URL(response.headers.get('location') as string)
    expect(location.pathname).toBe('/admin/pedidos')
  })

  /* As rotas de BFF não têm texto: devolvem `code` + `params`. */
  it('/en/api redireciona em vez de virar uma segunda rota de API', async () => {
    const response = await proxy(request('/en/api/admin/me'))
    expect(response.status).toBe(308)
    expect(new URL(response.headers.get('location') as string).pathname).toBe(
      '/api/admin/me',
    )
  })

  it('o /admin sem prefixo segue guardado', async () => {
    const response = await proxy(request('/admin/pedidos'))
    const location = response.headers.get('location')
    expect(location).toContain('/admin/login')
  })
})

describe('site da plataforma', () => {
  const PLATFORM = { host: 'floraelis.com.br' }

  /*
   * O site de vendas não é prefixado: a vitrine ganhou prefixo por causa da
   * busca orgânica, e esse público chega por indicação e anúncio. Servir a
   * página em inglês numa URL sem `hreflang`, cujos links voltam ao português,
   * seria o pior dos dois mundos — daí o redirect.
   */
  it('/en/precos redireciona para a forma sem prefixo', async () => {
    const response = await proxy(request('/en/precos', PLATFORM))
    expect(response.status).toBe(308)
    expect(new URL(response.headers.get('location') as string).pathname).toBe(
      '/precos',
    )
  })

  it('o texto ainda segue o Accept-Language', async () => {
    const response = await proxy(
      request('/precos', { ...PLATFORM, acceptLanguage: 'en-US,en;q=0.9' }),
    )
    expect(resolvedLocale(response)).toBe('en-US')
  })
})

describe('cabeçalho de locale', () => {
  /*
   * O cliente não escolhe o catálogo servido. Sem o `delete` antes do `set`,
   * mandar o próprio `x-fl-locale` contornaria os idiomas que a loja oferece.
   */
  it('descarta o x-fl-locale que veio do cliente', async () => {
    const headers = new Headers({
      host: 'flora-lis.localhost:3000',
      [LOCALE_HEADER]: 'es-419',
    })
    const response = await proxy(
      new NextRequest('http://flora-lis.localhost:3000/produtos', { headers }),
    )
    expect(resolvedLocale(response)).toBe('pt-BR')
  })
})
