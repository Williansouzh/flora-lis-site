import { headers } from 'next/headers'
import { getTenantHost } from '@/lib/api/public-cache'
import { settingsRepository, tenantRepository } from '@/lib/repositories'
import { safeJsonForScript } from '@/lib/security/safe-json'
import { getBaseUrl } from '@/lib/utils/base-url'

/**
 * Dados estruturados da LOJA (schema.org `Florist` + `WebSite`) na home.
 *
 * Só entra o que a loja realmente cadastrou: nome, endereço do site, logo e
 * redes. Nada de nota média, endereço ou horário inventados: o Google ignora
 * dado que não bate com o site, e dado falso em marcação estruturada pode
 * gerar ação manual contra o domínio.
 */
export async function StoreJsonLd() {
  const host = await getTenantHost()
  const [store, settings, baseUrl, nonce] = await Promise.all([
    tenantRepository.currentCached(host).catch(() => null),
    settingsRepository.getCached(host).catch(() => null),
    getBaseUrl(),
    headers().then((h) => h.get('x-nonce') ?? undefined),
  ])
  if (!store) return null

  const logo = settings?.theme?.logoUrl?.trim()
  const sameAs = [settings?.theme?.instagramUrl, settings?.theme?.facebookUrl]
    .map((url) => url?.trim())
    .filter((url): url is string => !!url && /^https?:\/\//.test(url))

  const graph = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        '@id': `${baseUrl}/#website`,
        name: store.name,
        url: baseUrl,
        potentialAction: {
          '@type': 'SearchAction',
          target: `${baseUrl}/produtos?busca={search_term_string}`,
          'query-input': 'required name=search_term_string',
        },
      },
      {
        '@type': 'Florist',
        '@id': `${baseUrl}/#store`,
        name: store.name,
        url: baseUrl,
        ...(logo ? { logo: logo.startsWith('http') ? logo : `${baseUrl}${logo}` } : {}),
        ...(sameAs.length > 0 ? { sameAs } : {}),
      },
    ],
  }

  return (
    <script
      nonce={nonce}
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: safeJsonForScript(graph) }}
    />
  )
}
