import { NextResponse, type NextRequest } from 'next/server'
import { SESSION_COOKIE, verifySession } from '@/lib/services/session'
import {
  PLATFORM_DOMAIN,
  PLATFORM_PREFIX,
  PLATFORM_ROOT_ENABLED,
  isLocalHost,
  isPlatformHost,
  isSharedPath,
} from '@/lib/platform-host'

/**
 * Proxy (middleware) do Next.js 16. Duas responsabilidades:
 *
 * 1. ROTEAMENTO POR HOST. O domínio raiz é o site de vendas do SaaS; os
 *    subdomínios e domínios próprios são vitrines de loja. Como dois grupos de
 *    rota não podem declarar `/` ao mesmo tempo, as páginas da plataforma vivem
 *    em `/plataforma/*` e são reescritas aqui — a URL que o visitante vê
 *    continua limpa.
 *
 * 2. PROTEÇÃO DO /admin. Verificação do JWT no edge com `jose`, antes de a
 *    página renderizar.
 */

const DEFAULT_STORE_SLUG = process.env.DEFAULT_TENANT_SLUG ?? 'flora-lis'

/** Páginas que existem no site da plataforma. */
const PLATFORM_PAGES = ['/', '/precos', '/cadastro', '/privacidade']

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl

  if (!isSharedPath(pathname)) {
    const routed = routeByHost(request, pathname)
    if (routed) return routed
  }

  if (pathname.startsWith('/admin')) return guardAdmin(request, pathname)

  return NextResponse.next()
}

/** Decide o que o host serve. `null` = nada a fazer, segue o fluxo normal. */
function routeByHost(request: NextRequest, pathname: string): NextResponse | null {
  const host = request.headers.get('host')
  const onPlatform = isPlatformHost(host)
  const isInternal =
    pathname === PLATFORM_PREFIX || pathname.startsWith(`${PLATFORM_PREFIX}/`)

  /*
   * A virada da raiz é opt-in (PLATFORM_ROOT_ENABLED). Desligada, este bloco
   * inteiro é pulado e o domínio raiz segue servindo a loja — o site de vendas
   * continua alcançável em /plataforma.
   */
  if (onPlatform && PLATFORM_ROOT_ENABLED) {
    /*
     * O prefixo interno vazou na URL (link colado, histórico). Redireciona
     * para a forma limpa em vez de servir as duas — duas URLs para a mesma
     * página dividem o SEO e confundem quem compartilha o link.
     */
    if (isInternal) {
      const url = request.nextUrl.clone()
      url.pathname = pathname.slice(PLATFORM_PREFIX.length) || '/'
      return NextResponse.redirect(url, 308)
    }

    /*
     * Estes caminhos eram da loja que ocupava o domínio raiz (/produtos,
     * /eventos, /sobre...). Em vez de 404, mandamos 301 para o subdomínio
     * dela: preserva quem tem o link salvo e transfere o SEO acumulado das
     * páginas de produto.
     */
    if (!isPlatformPage(pathname)) {
      const url = new URL(request.nextUrl)
      url.protocol = 'https:'
      url.host = `${DEFAULT_STORE_SLUG}.${PLATFORM_DOMAIN}`
      url.port = ''
      return NextResponse.redirect(url, 301)
    }

    // `/` → `/plataforma`, `/precos` → `/plataforma/precos`.
    const url = request.nextUrl.clone()
    url.pathname = `${PLATFORM_PREFIX}${pathname === '/' ? '' : pathname}`
    return NextResponse.rewrite(url)
  }

  if (isInternal) {
    /*
     * Serve o caminho interno onde ele faz sentido: no host da PLATAFORMA (é
     * onde o site de vendas mora enquanto a flag está desligada) e em
     * desenvolvimento. Em host de LOJA real, manda para a home dela — senão o
     * site do SaaS ficaria acessível em `qualquer-loja.dominio/plataforma`, o
     * mesmo vazamento de white-label que evitamos ao limpar o rodapé.
     */
    if (onPlatform || isLocalHost(host)) return null

    const url = request.nextUrl.clone()
    url.pathname = '/'
    return NextResponse.redirect(url)
  }

  return null
}

function isPlatformPage(pathname: string): boolean {
  return PLATFORM_PAGES.includes(pathname.replace(/\/+$/, '') || '/')
}

/** Exige sessão de admin, exceto nas páginas públicas de autenticação. */
async function guardAdmin(request: NextRequest, pathname: string) {
  if (pathname === '/admin/login' || pathname === '/admin/recuperar-senha') {
    return NextResponse.next()
  }

  const session = await verifySession(request.cookies.get(SESSION_COOKIE)?.value)
  if (!session) {
    return NextResponse.redirect(new URL('/admin/login', request.url))
  }
  return NextResponse.next()
}

export const config = {
  /*
   * Roda em tudo menos assets estáticos: o roteamento por host precisa ver a
   * raiz, e não só o /admin como antes.
   */
  matcher: ['/((?!_next/static|_next/image|favicon.ico|images/).*)'],
}
