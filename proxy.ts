import { NextResponse, type NextRequest } from 'next/server'
import {
  SESSION_COOKIE,
  isSecureCookie,
  verifySession,
} from '@/lib/services/session'
import {
  PLATFORM_DOMAIN,
  PLATFORM_PREFIX,
  PLATFORM_ROOT_ENABLED,
  isLocalHost,
  isPlatformHost,
  isSharedPath,
} from '@/lib/platform-host'
import {
  ADMIN_CSRF_COOKIE,
  ADMIN_CSRF_MAX_AGE,
  createAdminCsrfToken,
} from '@/lib/security/admin-csrf'
import {
  applySecurityResponseHeaders,
  buildContentSecurityPolicy,
  configuredCspMode,
  createCspNonce,
} from '@/lib/security/content-security-policy'
import {
  LOCALE_HEADER,
  resolveLocaleFromRequest,
} from '@/lib/i18n/resolve-locale'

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
 *
 * 3. RESOLUÇÃO DE LOCALE. Só os níveis baratos da cadeia (cookie,
 *    Accept-Language); o resultado viaja em `x-fl-locale`. A preferência da
 *    conta e o idioma padrão da loja são refinados no servidor, onde sessão e
 *    tenant já estão carregados — aqui não se toca no banco.
 */

const DEFAULT_STORE_SLUG = process.env.DEFAULT_TENANT_SLUG ?? 'flora-lis'

/** Páginas que existem no site da plataforma. */
const PLATFORM_PAGES = ['/', '/precos', '/cadastro', '/privacidade']

/**
 * Telas que o operador de balcão (`caixa`) pode abrir. A API já barra o resto
 * com 403; isto evita CARREGAR uma página do painel que ele não usa (que
 * quebraria no fetch protegido) e o manda de volta ao PDV.
 */
const CAIXA_ALLOWED: RegExp[] = [
  /^\/admin\/pdv(\/|$)/,
  /^\/admin\/caixa(\/|$)/,
  /^\/admin\/pedidos\/[^/]+\/recibo(\/|$)/,
]

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl
  const cspMode = configuredCspMode()
  const nonce = createCspNonce()
  /*
   * Só o painel pode enquadrar a si mesmo: a tela Aparência mostra a prévia da
   * loja num <iframe> para isolar o CSS da vitrine do CSS do admin. A vitrine
   * pública segue proibida de ser enquadrada por quem quer que seja.
   */
  const framing = { allowSelfFraming: pathname.startsWith('/admin') }
  const policy = buildContentSecurityPolicy(nonce, framing)
  const requestHeaders = new Headers(request.headers)
  requestHeaders.delete('x-nonce')
  requestHeaders.delete('content-security-policy')
  /*
   * Locale resolvido no edge (cookie → Accept-Language → default). O `delete`
   * antes do `set` é obrigatório e não é zelo excessivo: sem ele, um cliente
   * mandaria o próprio `x-fl-locale` e escolheria o catálogo servido,
   * contornando os locales que a loja realmente oferece. Mesmo cuidado que já
   * se aplica a `x-nonce` e `content-security-policy` acima.
   */
  requestHeaders.delete(LOCALE_HEADER)
  requestHeaders.set(LOCALE_HEADER, resolveLocaleFromRequest(request))
  if (cspMode !== 'off') {
    requestHeaders.set('x-nonce', nonce)
    // O Next extrai este nonce e o aplica aos scripts/styles que ele próprio
    // injeta. Só a resposta ao browser decide entre report-only e enforcement.
    requestHeaders.set('Content-Security-Policy', policy)
  }

  let response: NextResponse | null = null

  if (!isSharedPath(pathname)) {
    response = routeByHost(request, pathname, requestHeaders)
  }

  if (!response && pathname.startsWith('/admin')) {
    response = await guardAdmin(request, pathname, requestHeaders)
  }

  response ??= NextResponse.next({ request: { headers: requestHeaders } })
  return applySecurityResponseHeaders(
    response,
    request,
    policy,
    cspMode,
    framing,
  )
}

/** Decide o que o host serve. `null` = nada a fazer, segue o fluxo normal. */
function routeByHost(
  request: NextRequest,
  pathname: string,
  requestHeaders: Headers,
): NextResponse | null {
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
    return NextResponse.rewrite(url, { request: { headers: requestHeaders } })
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
async function guardAdmin(
  request: NextRequest,
  pathname: string,
  requestHeaders: Headers,
) {
  if (
    pathname === '/admin/login' ||
    pathname === '/admin/recuperar-senha' ||
    pathname === '/admin/entrar' ||
    pathname === '/admin/loja-suspensa'
  ) {
    return NextResponse.next({ request: { headers: requestHeaders } })
  }

  const session = await verifySession(request.cookies.get(SESSION_COOKIE)?.value)
  if (!session) {
    return NextResponse.redirect(new URL('/admin/login', request.url))
  }
  // Operador de balcão fica confinado ao PDV/Caixa/recibo.
  if (
    session.role === 'caixa' &&
    !CAIXA_ALLOWED.some((re) => re.test(pathname))
  ) {
    return NextResponse.redirect(new URL('/admin/pdv', request.url))
  }
  const response = NextResponse.next({ request: { headers: requestHeaders } })
  if (!request.cookies.has(ADMIN_CSRF_COOKIE)) {
    response.cookies.set(ADMIN_CSRF_COOKIE, createAdminCsrfToken(), {
      httpOnly: false,
      secure: isSecureCookie(),
      sameSite: 'strict',
      path: '/',
      maxAge: ADMIN_CSRF_MAX_AGE,
    })
  }
  return response
}

export const config = {
  /*
   * Roda em tudo menos assets estáticos: o roteamento por host precisa ver a
   * raiz, e não só o /admin como antes.
   */
  matcher: ['/((?!_next/static|_next/image|favicon.ico|images/).*)'],
}
