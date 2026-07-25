import 'server-only'
import { headers } from 'next/headers'
import { unstable_cache } from 'next/cache'
import { apiFetch, type ApiV1RequestPath } from './client'

/**
 * Cache de LEITURA PÚBLICA por tenant para o storefront.
 *
 * O layout do site faz 3 chamadas à API por render (settings + tenant +
 * campanha) e cada página herda isso — sob tráfego real, a carga da API cresce
 * linear com as visitas. Aqui cacheamos essas leituras no Data Cache do Next,
 * com o HOST como parte explícita da chave (isolamento por tenant — nunca
 * servir dados de uma loja para outra) e TTL curto. `revalidateTag` (nas
 * mutações do admin) dá propagação imediata; o TTL é a rede de segurança.
 */
const PUBLIC_TTL_SECONDS = 30

export async function getTenantHost(): Promise<string> {
  try {
    const h = await headers()
    return h.get('x-forwarded-host') ?? h.get('host') ?? ''
  } catch {
    return ''
  }
}

/** Tag da vitrine (settings/tema/tenant) de um host. */
export function storeTag(host: string): string {
  return `store:${host}`
}

/** Tag da campanha ativa de um host. */
export function campaignTag(host: string): string {
  return `campaign:${host}`
}

/**
 * Leitura pública cacheada por tenant. A chave inclui o `host`, então lojas
 * diferentes nunca compartilham entrada de cache.
 */
export function cachedGet<T>(
  path: ApiV1RequestPath,
  host: string,
  tag: string,
  ttl: number = PUBLIC_TTL_SECONDS,
): Promise<T> {
  // O `apiFetch` interno é `no-store`; quem cacheia (por tenant, com o host na
  // chave) é o `unstable_cache`. `revalidateTag(tag)` invalida sob demanda.
  return unstable_cache(
    () => apiFetch<T>(path, { host }),
    ['public-get', path, host],
    { revalidate: ttl, tags: [tag] },
  )()
}
