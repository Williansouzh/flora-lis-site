/**
 * Distingue o host da PLATAFORMA (site de vendas do SaaS) do host de uma LOJA.
 *
 * Sem estado e sem dependência de Node: roda no proxy (Edge), em Server
 * Components e no build.
 *
 * Regra: o domínio raiz e o `www` pertencem à plataforma. Qualquer subdomínio
 * (`{slug}.dominio`) ou domínio próprio verificado pertence a uma loja.
 *
 * `localhost` e IPs continuam sendo LOJA por padrão — é o que mantém o
 * desenvolvimento da vitrine funcionando em `localhost:3000` sem host
 * fabricado. Para trabalhar no site da plataforma localmente, acesse
 * `/plataforma` direto ou liste o host em `PLATFORM_HOSTS`.
 */

/** Domínio raiz da plataforma (mesmo valor que a API usa para resolver lojas). */
export const PLATFORM_DOMAIN = (
  process.env.PLATFORM_DOMAIN ?? 'floraelis.com.br'
).toLowerCase()

/**
 * Hosts extras tratados como plataforma, separados por vírgula. Serve para
 * ambientes de homologação e para inverter o comportamento em desenvolvimento
 * (ex.: `PLATFORM_HOSTS=localhost:3000`).
 */
const EXTRA_HOSTS = (process.env.PLATFORM_HOSTS ?? '')
  .split(',')
  .map((h) => normalizeHost(h))
  .filter(Boolean)

/** Prefixo interno das páginas da plataforma (o visitante nunca o vê na URL). */
export const PLATFORM_PREFIX = '/plataforma'

/**
 * Caminhos que NÃO são reescritos nem redirecionados, em nenhum host:
 * a API/BFF, os uploads e o painel — o superadmin entra pelo domínio raiz.
 */
export const SHARED_PATHS = ['/api', '/uploads', '/admin', '/_next']

export function normalizeHost(raw: string): string {
  return raw.toLowerCase().trim().replace(/:\d+$/, '')
}

/**
 * Host de desenvolvimento (localhost / IP). Serve de vitrine por padrão, mas é
 * o único lugar onde o caminho interno `/plataforma` é acessível direto — para
 * trabalhar no site de vendas sem fabricar um host.
 */
export function isLocalHost(rawHost: string | null | undefined): boolean {
  if (!rawHost) return false
  const host = normalizeHost(rawHost)
  return (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '0.0.0.0' ||
    host.endsWith('.localhost') ||
    /^\d{1,3}(\.\d{1,3}){3}$/.test(host)
  )
}

export function isPlatformHost(rawHost: string | null | undefined): boolean {
  if (!rawHost) return false
  const host = normalizeHost(rawHost)
  // Compara com porta e sem porta: `PLATFORM_HOSTS=localhost:3000` precisa casar.
  if (EXTRA_HOSTS.includes(host) || EXTRA_HOSTS.includes(rawHost.toLowerCase().trim())) {
    return true
  }
  return host === PLATFORM_DOMAIN || host === `www.${PLATFORM_DOMAIN}`
}

/** `true` quando o caminho é compartilhado (não sofre rewrite/redirect). */
export function isSharedPath(pathname: string): boolean {
  return SHARED_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`))
}
