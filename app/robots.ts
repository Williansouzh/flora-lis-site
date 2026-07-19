import type { MetadataRoute } from 'next'
import { getBaseUrl } from '@/lib/utils/base-url'

/** robots.txt DA LOJA que atende a request (aponta para o sitemap dela). */
export default async function robots(): Promise<MetadataRoute.Robots> {
  const baseUrl = await getBaseUrl()

  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: ['/admin', '/api/', '/checkout/sucesso', '/meu-pedido', '/conta'],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  }
}
