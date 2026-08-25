import type { MetadataRoute } from 'next'
import { headers } from 'next/headers'
import { getBaseUrl } from '@/lib/utils/base-url'
import { isPlatformHost } from '@/lib/platform-host'

/**
 * robots.txt do HOST que atende a request. Mesma razão do `sitemap.ts` ao
 * lado: este arquivo responde tanto no domínio da plataforma quanto no
 * subdomínio de cada loja, e os caminhos privados de um não existem no outro.
 */
export default async function robots(): Promise<MetadataRoute.Robots> {
  const baseUrl = await getBaseUrl()
  const headerList = await headers()
  const host = headerList.get('x-forwarded-host') ?? headerList.get('host')

  const disallow = isPlatformHost(host)
    ? ['/admin', '/api/']
    : ['/admin', '/api/', '/checkout/sucesso', '/meu-pedido', '/conta']

  return {
    rules: [{ userAgent: '*', allow: '/', disallow }],
    sitemap: `${baseUrl}/sitemap.xml`,
  }
}
