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

/** Prefixo interno das páginas da plataforma. */
export const PLATFORM_PREFIX = '/plataforma'

/**
 * A raiz do domínio serve o site do SaaS?
 *
 * DESLIGADO por padrão, e de propósito. Ligar isto muda o endereço público da
 * loja que hoje ocupa a raiz: ela passa a atender em `{slug}.{dominio}`, e todo
 * caminho antigo vira 301 para lá. Sem o DNS wildcard resolvendo E com
 * certificado emitido, isso tira a loja do ar.
 *
 * Com a flag desligada nada muda em produção: a raiz continua servindo a loja,
 * e o site de vendas fica acessível em `/plataforma`. Ligue só depois de
 * conferir o DNS — ver "Virada da raiz para o SaaS" no RUNBOOK.
 */
export const PLATFORM_ROOT_ENABLED = process.env.PLATFORM_ROOT_ENABLED === 'true'

/**
 * Prefixo a usar nos links INTERNOS do site de vendas. Vazio quando a raiz já
 * é a plataforma; `/plataforma` enquanto a flag está desligada — senão os
 * links apontariam para páginas que ainda não existem na raiz.
 */
export const PLATFORM_BASE = PLATFORM_ROOT_ENABLED ? '' : PLATFORM_PREFIX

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
