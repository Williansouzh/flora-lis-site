/**
 * Distingue o host da PLATAFORMA (site de vendas do SaaS) do host de uma LOJA.
 *
 * Sem estado e sem dependência de Node: roda no proxy (Edge), em Server
 * Components e no build.
 *
 * Regra única, e ela vale igual em produção e em desenvolvimento: **o host
 * "pelado" é a plataforma; toda loja mora num rótulo à esquerda dele**. O
 * domínio raiz, o `www` e o loopback (`localhost`, `127.0.0.1`) são
 * plataforma; `{slug}.dominio`, `{slug}.localhost` e domínios próprios
 * verificados são lojas.
 *
 * Antes o loopback era LOJA, para poder abrir a vitrine em `localhost:3000`
 * sem fabricar host. O preço era um ambiente de desenvolvimento que mentia
 * sobre a arquitetura: a loja padrão não tinha slug em lugar nenhum, e o site
 * da plataforma — a primeira página do produto — só existia num caminho
 * interno que ninguém abria. Hoje a vitrine de desenvolvimento abre em
 * `{slug}.localhost:3000`, que o navegador resolve para o loopback sozinho.
 *
 * IPs de rede (`192.168.x.x`) continuam sendo LOJA: é como se testa a vitrine
 * no celular, e `{slug}.192.168.0.10` não resolve em lugar nenhum.
 */

/**
 * Nome do SaaS. Constante, e não variável de ambiente: o valor é lido também
 * no navegador, onde só `NEXT_PUBLIC_*` chega, e uma marca que muda entre
 * servidor e cliente vira erro de hidratação.
 *
 * É a marca da PLATAFORMA. O nome que o visitante e o lojista veem na vitrine
 * e no painel é o da loja (`tenant.name`) — usar este ali mostra a marca
 * errada para todo mundo que não é a plataforma.
 */
export const PLATFORM_NAME = 'Floruna'

/** Domínio raiz da plataforma (mesmo valor que a API usa para resolver lojas). */
export const PLATFORM_DOMAIN = (
  process.env.PLATFORM_DOMAIN ?? 'floruna.com.br'
).toLowerCase()

/**
 * Hosts extras tratados como plataforma, separados por vírgula. Serve para
 * ambientes de homologação (ex.: `PLATFORM_HOSTS=staging.exemplo.com`).
 */
const EXTRA_HOSTS = (process.env.PLATFORM_HOSTS ?? '')
  .split(',')
  .map((h) => normalizeHost(h))
  .filter(Boolean)

/** Prefixo interno das páginas da plataforma. */
export const PLATFORM_PREFIX = '/plataforma'

/**
 * Caminhos PÚBLICOS que o site de vendas atende na raiz.
 *
 * Lista explícita, e não uma varredura de rotas, porque quem consulta é o
 * proxy (Edge, sem filesystem). O que não está aqui é tratado como caminho
 * herdado da loja que ocupava a raiz e recebe 301 para o subdomínio dela — ou
 * seja, **esquecer de acrescentar uma página nova a esta lista manda o
 * visitante para outra loja**. Um teste em `proxy.test.ts` varre
 * `app/(plataforma)` e falha quando as duas divergem.
 */
export const PLATFORM_PAGES = [
  '/',
  '/precos',
  '/cadastro',
  '/privacidade',
  '/templates',
] as const

/**
 * Arquivos de metadados que existem na raiz de QUALQUER host.
 *
 * Ficam fora da regra de "caminho não listado é da loja": sem isto o
 * `robots.txt` e o `sitemap.xml` do domínio da plataforma respondem 301 para o
 * subdomínio da loja padrão, e o buscador nunca chega ao arquivo que descreve
 * o site de vendas — ele só vê um redirecionamento para outro domínio.
 */
export const ROOT_METADATA_PATHS = [
  '/robots.txt',
  '/sitemap.xml',
  // Verificação de propriedade do Google Search Console (arquivo em
  // `public/`). Com 301 para a loja, o Google não valida o domínio.
  '/google2922bbf075a9923c.html',
] as const

/**
 * A raiz do domínio serve o site do SaaS?
 *
 * LIGADO por padrão: é a arquitetura do produto — a raiz é a plataforma e toda
 * loja tem slug. Desligar (`PLATFORM_ROOT_ENABLED=false`) devolve a raiz à loja
 * padrão e é a saída de emergência para um domínio onde `{slug}.{dominio}`
 * ainda não resolve ou não tem certificado: sem isso, ligar tira a loja do ar.
 * Ver "Virada da raiz para o SaaS" no RUNBOOK.
 */
export const PLATFORM_ROOT_ENABLED =
  process.env.PLATFORM_ROOT_ENABLED !== 'false'

/**
 * Prefixo a usar nos links INTERNOS do site de vendas. Vazio quando a raiz já
 * é a plataforma; `/plataforma` quando a virada está desligada — senão os
 * links apontariam para páginas que ainda não existem na raiz.
 */
export const PLATFORM_BASE = PLATFORM_ROOT_ENABLED ? '' : PLATFORM_PREFIX

/**
 * Caminhos que NÃO são reescritos nem redirecionados, em nenhum host:
 * a API/BFF, os uploads e o painel — o superadmin entra pelo domínio raiz.
 */
export const SHARED_PATHS = ['/api', '/uploads', '/admin', '/_next']

/** Hosts de loopback, sem rótulo à esquerda. São plataforma. */
const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '0.0.0.0', '[::1]'])

export function normalizeHost(raw: string): string {
  return raw.toLowerCase().trim().replace(/:\d+$/, '')
}

/** A porta do host, com os dois-pontos (`:3000`), ou string vazia. */
function portOf(raw: string): string {
  return /:\d+$/.exec(raw.trim())?.[0] ?? ''
}

function isIpAddress(host: string): boolean {
  return /^\d{1,3}(\.\d{1,3}){3}$/.test(host)
}

/**
 * Host de desenvolvimento (loopback / IP / `*.localhost`). Não decide quem é
 * plataforma — só diz que o endereço é local, o que define o esquema (`http`)
 * e a necessidade de preservar a porta ao montar URLs entre hosts.
 */
export function isLocalHost(rawHost: string | null | undefined): boolean {
  if (!rawHost) return false
  const host = normalizeHost(rawHost)
  return (
    LOOPBACK_HOSTS.has(host) || host.endsWith('.localhost') || isIpAddress(host)
  )
}

export function isPlatformHost(rawHost: string | null | undefined): boolean {
  if (!rawHost) return false
  const host = normalizeHost(rawHost)
  // Compara com porta e sem porta: `PLATFORM_HOSTS=localhost:3000` precisa casar.
  if (
    EXTRA_HOSTS.includes(host) ||
    EXTRA_HOSTS.includes(rawHost.toLowerCase().trim())
  ) {
    return true
  }
  if (LOOPBACK_HOSTS.has(host)) return true
  return host === PLATFORM_DOMAIN || host === `www.${PLATFORM_DOMAIN}`
}

/**
 * Origem pública do site da plataforma, VISTA DE `rawHost`.
 *
 * Existe porque a loja e a plataforma moram em hosts diferentes: um link do
 * rodapé da vitrine para a página inicial da plataforma não é um caminho, é
 * outro endereço. Em desenvolvimento tem de preservar a porta, senão o link
 * cai num `localhost:80` que não existe.
 */
export function platformOriginFor(rawHost: string | null | undefined): string {
  if (rawHost && isLocalHost(rawHost)) {
    const host = normalizeHost(rawHost)
    const port = portOf(rawHost)
    // `{slug}.localhost` → `localhost`; IP de rede não tem plataforma própria,
    // então ele mesmo serve (é o único endereço que o celular alcança).
    if (host.endsWith('.localhost')) return `http://localhost${port}`
    return `http://${host}${port}`
  }
  return `https://${PLATFORM_DOMAIN}`
}

/**
 * Origem pública de uma LOJA, vista de `rawHost`. `null` quando o host atual
 * não admite subdomínio (IP de rede) — aí não há para onde mandar.
 */
export function storeOriginFor(
  slug: string,
  rawHost: string | null | undefined,
): string | null {
  if (rawHost && isLocalHost(rawHost)) {
    const host = normalizeHost(rawHost)
    const port = portOf(rawHost)
    if (isIpAddress(host)) return null
    return `http://${slug}.localhost${port}`
  }
  return `https://${slug}.${PLATFORM_DOMAIN}`
}

/** `true` quando o caminho é compartilhado (não sofre rewrite/redirect). */
export function isSharedPath(pathname: string): boolean {
  return SHARED_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`))
}
