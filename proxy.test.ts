import { NextRequest } from 'next/server'
import { describe, expect, it, vi } from 'vitest'
import { LOCALE_COOKIE, LOCALE_HEADER } from '@/lib/i18n/resolve-locale'
import { PLATFORM_PAGES, ROOT_METADATA_PATHS } from '@/lib/platform-host'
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

/*
 * A regra que faz `localhost:3000` ser a plataforma e não uma loja: host
 * "pelado" é o site do SaaS, toda vitrine mora num rótulo à esquerda dele.
 * Sem estes testes, a virada regride em silêncio — a vitrine na raiz renderiza
 * normalmente, só que servindo a loja padrão a quem pediu a plataforma.
 */
describe('roteamento por host', () => {
  it('a raiz do loopback serve o site da plataforma', async () => {
    const response = await proxy(request('/', { host: 'localhost:3000' }))
    const rewrite = response.headers.get('x-middleware-rewrite')

    expect(new URL(rewrite as string).pathname).toBe('/plataforma')
  })

  it('a raiz do domínio serve o site da plataforma', async () => {
    const response = await proxy(request('/precos', { host: 'floraelis.com.br' }))
    const rewrite = response.headers.get('x-middleware-rewrite')

    expect(new URL(rewrite as string).pathname).toBe('/plataforma/precos')
  })

  /*
   * O caminho antigo da loja que ocupava a raiz. 301 (e não 404) preserva o
   * link salvo e transfere o SEO das páginas de produto para o subdomínio.
   */
  it('caminho de loja na raiz vai para o subdomínio dela', async () => {
    const response = await proxy(request('/produtos', { host: 'localhost:3000' }))

    expect(response.status).toBe(301)
    expect(response.headers.get('location')).toBe(
      'http://flora-lis.localhost:3000/produtos',
    )
  })

  it('o subdomínio continua servindo a vitrine', async () => {
    const response = await proxy(
      request('/produtos', { host: 'flora-lis.localhost:3000' }),
    )

    expect(response.status).toBe(200)
    expect(response.headers.get('x-middleware-rewrite')).toBeNull()
  })

  /*
   * White-label: o site que anuncia a plataforma não pode ser alcançável pela
   * porta lateral no host de uma loja cliente.
   */
  it('o host de loja não serve o caminho interno da plataforma', async () => {
    const response = await proxy(
      request('/plataforma', { host: 'flora-lis.localhost:3000' }),
    )

    expect(new URL(response.headers.get('location') as string).pathname).toBe('/')
  })

  /*
   * `{slug}.192.168.0.10` não resolve em lugar nenhum, então o IP de rede
   * continua servindo a vitrine — é como se testa a loja no celular.
   */
  it('IP de rede continua sendo host de loja', async () => {
    const response = await proxy(
      request('/produtos', { host: '192.168.0.10:3000' }),
    )

    expect(response.status).toBe(200)
  })
})

/*
 * O gate que impede a repetição do que aconteceu com `/templates`: a página
 * existia, o header linkava, e como ela não estava em `PLATFORM_PAGES` o proxy
 * a tratava como caminho herdado da loja — o clique saía do site de vendas e
 * caía numa floricultura.
 */
describe('PLATFORM_PAGES cobre o site de vendas', () => {
  it('toda página em app/(plataforma) está na lista do proxy', async () => {
    const { readdirSync } = await import('node:fs')
    const { join } = await import('node:path')
    const root = join(process.cwd(), 'app', '(plataforma)', 'plataforma')

    const routes: string[] = []
    const walk = (dir: string, route: string) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        if (entry.isDirectory()) {
          walk(join(dir, entry.name), `${route}/${entry.name}`)
        } else if (entry.name === 'page.tsx') {
          routes.push(route || '/')
        }
      }
    }
    walk(root, '')

    expect(routes.length).toBeGreaterThan(1)
    expect([...routes].sort()).toEqual([...PLATFORM_PAGES].sort())
  })

  it('cada uma delas é servida na raiz, não redirecionada para a loja', async () => {
    for (const page of PLATFORM_PAGES) {
      const response = await proxy(request(page, { host: 'localhost:3000' }))
      const rewrite = response.headers.get('x-middleware-rewrite')

      expect(rewrite, `${page} deveria ser servida na raiz`).toBeTruthy()
      expect(new URL(rewrite as string).pathname).toBe(
        `/plataforma${page === '/' ? '' : page}`,
      )
    }
  })
})

/*
 * Sem isto o `robots.txt` e o `sitemap.xml` do domínio da plataforma caem na
 * regra de "caminho não listado é da loja" e respondem 301 para o subdomínio —
 * o buscador nunca alcança o arquivo que descreve o site de vendas.
 */
describe('metadados da raiz', () => {
  for (const path of ROOT_METADATA_PATHS) {
    it(`${path} é servido no host da plataforma`, async () => {
      const response = await proxy(request(path, { host: 'localhost:3000' }))

      expect(response.status).toBe(200)
      expect(response.headers.get('location')).toBeNull()
    })

    it(`${path} continua servido no host de loja`, async () => {
      const response = await proxy(
        request(path, { host: 'flora-lis.localhost:3000' }),
      )

      expect(response.status).toBe(200)
    })
  }
})
