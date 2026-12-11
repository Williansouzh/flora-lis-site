/**
 * Strangler Fig: escolhe, chamada a chamada, qual backend atende — a API NestJS
 * (Mongo) ou a API .NET (PostgreSQL) que a substitui.
 *
 * A unidade de corte é a LOJA, não o módulo. Com dois bancos, rotear só um
 * módulo de uma loja (catálogo no .NET, checkout no Nest) faria os dois lados
 * divergirem (estoque vendido num, disponível no outro). Então: a loja é
 * migrada pelo ETL (floruna-dotnet/src/Floruna.Migration) e, a partir daí,
 * TODO o tráfego dela vai para o .NET — exceto módulos declarados
 * independentes dos dados da loja (`NEST_ONLY_MODULES`, padrão: i18n).
 *
 * Sem `DOTNET_API_URL`, nada muda: tudo continua no Nest. Voltar uma loja é
 * tirar o host de `DOTNET_TENANT_HOSTS` — com a ressalva de que o que ela
 * gravou no .NET depois do corte não existe no Mongo (ver docs/migracao.md
 * no floruna-dotnet: janela de reversão).
 */
export interface BackendRouting {
  nestUrl: string
  dotnetUrl?: string
  /** Hosts (subdomínio ou domínio próprio) das lojas já migradas, normalizados. */
  dotnetHosts: ReadonlySet<string>
  /** Primeiro segmento do caminho que fica no Nest mesmo para lojas migradas. */
  nestOnlyModules: ReadonlySet<string>
}

function list(value: string | undefined): Set<string> {
  return new Set(
    (value ?? '')
      .split(',')
      .map((item) => normalizeHost(item))
      .filter(Boolean),
  )
}

/** `Loja.Floruna.com.br:443` → `loja.floruna.com.br`. */
export function normalizeHost(host: string): string {
  return host.trim().toLowerCase().replace(/:\d+$/, '')
}

export function routingFromEnv(env: Record<string, string | undefined> = process.env): BackendRouting {
  return {
    nestUrl: env.API_URL ?? 'http://localhost:4000/api/v1',
    dotnetUrl: env.DOTNET_API_URL || undefined,
    dotnetHosts: list(env.DOTNET_TENANT_HOSTS),
    nestOnlyModules: list(env.NEST_ONLY_MODULES ?? 'i18n'),
  }
}

/** Módulo = primeiro segmento do caminho relativo (`/products/abc?x=1` → `products`). */
export function moduleOf(path: string): string {
  return path.replace(/^\/+/, '').split(/[/?#]/, 1)[0]?.toLowerCase() ?? ''
}

/**
 * Base da URL para esta chamada. Sem host (build/prerender), loja não migrada
 * ou módulo independente → Nest. Loja migrada → .NET.
 */
export function resolveApiBase(
  path: string,
  tenantHost: string | undefined,
  routing: BackendRouting,
): string {
  if (!routing.dotnetUrl || !tenantHost) return routing.nestUrl
  if (!routing.dotnetHosts.has(normalizeHost(tenantHost))) return routing.nestUrl
  if (routing.nestOnlyModules.has(moduleOf(path))) return routing.nestUrl
  return routing.dotnetUrl
}

/** Qual backend atendeu (para log/telemetria do BFF). */
export function backendOf(base: string, routing: BackendRouting): 'nest' | 'dotnet' {
  return routing.dotnetUrl && base === routing.dotnetUrl ? 'dotnet' : 'nest'
}
