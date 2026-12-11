import { NextResponse, type NextRequest } from 'next/server'
import {
  SESSION_COOKIE,
  isSecureCookie,
  verifySession,
} from '@/lib/services/session'
import {
  PLATFORM_PAGES,
  PLATFORM_PREFIX,
  PLATFORM_ROOT_ENABLED,
  ROOT_METADATA_PATHS,
  isPlatformHost,
  isSharedPath,
  storeOriginFor,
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
  LOCALE_PINNED_HEADER,
  PATHNAME_HEADER,
  resolveLocaleFromRequest,
} from '@/lib/i18n/resolve-locale'
import { splitLocalePath } from '@/lib/i18n/locale-path'
import type { Locale } from '@/types/i18n'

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
 * 3. RESOLUÇÃO DE LOCALE. O prefixo de idioma da vitrine (`/en/produtos`) é
 *    retirado do caminho AQUI, antes de qualquer outra decisão de rota — o
 *    roteamento por host e a guarda do /admin continuam vendo o caminho limpo,
 *    sem saber que o prefixo existe. Fora isso, só os níveis baratos da cadeia
 *    (cookie, Accept-Language); o resultado viaja em `x-fl-locale`. A
 *    preferência da conta e o idioma padrão da loja são refinados no servidor,
 *    onde sessão e tenant já estão carregados — aqui não se toca no banco.
 */

const DEFAULT_STORE_SLUG = process.env.DEFAULT_TENANT_SLUG ?? 'flora-lis'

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

/**
 * Caminhos onde o prefixo de idioma NÃO existe.
 *
 * O painel não é prefixado porque o idioma dele é da CONTA, não da URL: quem
 * opera escolhe uma vez, em Configurações, e vale em qualquer tela e em
 * qualquer dispositivo. Um `/en/admin/pedidos` seria uma segunda forma de
 * dizer a mesma coisa, e a primeira a sair de sincronia.
 *
 * As rotas de API não são prefixadas porque não têm texto: devolvem `code` +
 * `params`, e quem traduz é quem renderiza.
 */
function isUnprefixed(pathname: string): boolean {
  return (
    pathname.startsWith('/admin') ||
    pathname.startsWith('/api/') ||
    pathname.startsWith('/_next/')
  )
}

export async function proxy(request: NextRequest) {
  const rawPathname = request.nextUrl.pathname
  /*
   * O prefixo sai do caminho antes de tudo. `localeFromPath` só é lido depois,
   * na resolução do idioma — o resto do proxy trabalha com `pathname` limpo e
   * não precisa saber que a vitrine é multi-idioma.
   */
  const split = isUnprefixed(rawPathname)
    ? { locale: null, pathname: rawPathname }
    : splitLocalePath(rawPathname)
  const localeFromPath = split.locale
  const pathname = split.pathname

  /*
   * `/en/admin/pedidos` existe como URL, mas não deve: o painel tem UMA forma
   * canônica. Redireciona em vez de servir — servir daria ao painel um segundo
   * endereço por idioma, e é o tipo de duplicata que vira link salvo, print em
   * chamado de suporte e sessão perdida quando alguém a compartilha.
   */
  if (localeFromPath && isUnprefixed(pathname)) {
    const url = request.nextUrl.clone()
    url.pathname = pathname
    return NextResponse.redirect(url, 308)
  }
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
  // Preserve the original authority through rewrites. In Docker, the
  // server-side runtime can otherwise see only the internal localhost host,
  // making every storefront resolve as the same tenant.
  const requestHost = request.headers.get('host')
  requestHeaders.delete('x-forwarded-host')
  if (requestHost) requestHeaders.set('x-forwarded-host', requestHost)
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
  requestHeaders.delete(LOCALE_PINNED_HEADER)
  requestHeaders.set(
    LOCALE_HEADER,
    resolveLocaleFromRequest(request, localeFromPath),
  )
  if (localeFromPath) requestHeaders.set(LOCALE_PINNED_HEADER, '1')
  requestHeaders.delete(PATHNAME_HEADER)
  requestHeaders.set(PATHNAME_HEADER, pathname)
  if (cspMode !== 'off') {
    requestHeaders.set('x-nonce', nonce)
    // O Next extrai este nonce e o aplica aos scripts/styles que ele próprio
    // injeta. Só a resposta ao browser decide entre report-only e enforcement.
    requestHeaders.set('Content-Security-Policy', policy)
  }

  let response: NextResponse | null = null

  if (!isSharedPath(pathname) && !isRootMetadata(pathname)) {
    response = routeByHost(request, pathname, requestHeaders, localeFromPath)
  }

  if (!response && pathname.startsWith('/admin')) {
    response = await guardAdmin(request, pathname, requestHeaders)
  }

  /*
   * Nenhuma outra regra reclamou do caminho, mas o prefixo ainda está na URL —
   * reescreve para a rota real. É rewrite e não redirect de propósito: a URL
   * que o visitante vê (e compartilha, e o Google indexa) continua sendo a
   * prefixada.
   */
  if (!response && localeFromPath) {
    const url = request.nextUrl.clone()
    url.pathname = pathname
    response = NextResponse.rewrite(url, {
      request: { headers: requestHeaders },
    })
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
  localeFromPath: Locale | null,
): NextResponse | null {
  const host = request.headers.get('host')
  const onPlatform = isPlatformHost(host)

  /*
   * O site de vendas NÃO é prefixado por idioma, e `/en/precos` redireciona
   * para `/precos`.
   *
   * A vitrine ganhou prefixo porque a loja vive de busca orgânica e precisa de
   * uma URL por idioma para ser indexada nas três. O site da plataforma tem
   * outro público — um lojista que chega por indicação ou anúncio — e o custo
   * não se paga: o prefixo teria de atravessar o `PLATFORM_PREFIX`, que já é
   * uma reescrita, e cada link do rodapé e do header viraria mais um lugar
   * para esquecer. O texto continua traduzido; quem decide o idioma é o cookie
   * e o `Accept-Language`.
   *
   * Redirecionar, e não servir, é o que evita o meio-termo: uma página em
   * inglês numa URL sem `hreflang`, cujos links devolvem o visitante ao
   * português no primeiro clique.
   */
  if (onPlatform && localeFromPath) {
    const url = request.nextUrl.clone()
    url.pathname = pathname
    return NextResponse.redirect(url, 308)
  }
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
     * páginas de produto. Em desenvolvimento o destino é
     * `{slug}.localhost:3000` — mesma regra, endereço local.
     */
    if (!isPlatformPage(pathname)) {
      const origin = storeOriginFor(DEFAULT_STORE_SLUG, host)
      // Host sem subdomínio possível (IP de rede): não há loja para onde
      // mandar, então a raiz da plataforma é o destino honesto.
      if (!origin) {
        const url = request.nextUrl.clone()
        url.pathname = '/'
        return NextResponse.redirect(url, 307)
      }
      const path = request.nextUrl.pathname + request.nextUrl.search
      return NextResponse.redirect(new URL(path, origin), 301)
    }

    // `/` → `/plataforma`, `/precos` → `/plataforma/precos`.
    const url = request.nextUrl.clone()
    url.pathname = `${PLATFORM_PREFIX}${pathname === '/' ? '' : pathname}`
    return NextResponse.rewrite(url, { request: { headers: requestHeaders } })
  }

  if (isInternal) {
    /*
     * Serve o caminho interno só no host da PLATAFORMA — é onde o site de
     * vendas mora enquanto a flag está desligada. Em host de LOJA manda para a
     * home dela: senão o site do SaaS ficaria acessível em
     * `qualquer-loja.dominio/plataforma`, e a vitrine de um cliente teria uma
     * porta lateral para a página que anuncia que ela é um template.
     *
     * `{slug}.localhost` NÃO é exceção. Era, quando o loopback servia de
     * vitrine e não havia outro jeito de abrir o site de vendas localmente;
     * hoje `localhost:3000` já é a plataforma, e manter a exceção só faria o
     * desenvolvimento divergir de produção no exato ponto que ele deveria
     * exercitar.
     */
    if (onPlatform) return null

    const url = request.nextUrl.clone()
    url.pathname = '/'
    return NextResponse.redirect(url)
  }

  return null
}

function isPlatformPage(pathname: string): boolean {
  const clean = pathname.replace(/\/+$/, '') || '/'
  return (PLATFORM_PAGES as readonly string[]).includes(clean)
}

/**
 * `robots.txt` e `sitemap.xml` existem na raiz dos DOIS mundos e se viram
 * sozinhos: `app/robots.ts` e `app/sitemap.ts` olham o host e decidem o que
 * emitir. Deixá-los passar pelo roteamento por host os quebraria nas duas
 * pontas — o 301 tira o arquivo do domínio da plataforma, e a reescrita para
 * `/plataforma/robots.txt` cai numa rota que não existe.
 */
function isRootMetadata(pathname: string): boolean {
  return (ROOT_METADATA_PATHS as readonly string[]).includes(pathname)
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
    pathname === '/admin/primeiro-acesso' ||
    pathname === '/admin/loja-suspensa'
  ) {
    return NextResponse.next({ request: { headers: requestHeaders } })
  }

  const session = await verifySession(
    request.cookies.get(SESSION_COOKIE)?.value,
  )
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
