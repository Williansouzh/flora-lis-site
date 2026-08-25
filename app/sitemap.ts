import type { MetadataRoute } from 'next'
import { headers } from 'next/headers'
import { productRepository } from '@/lib/repositories'
import { getBaseUrl } from '@/lib/utils/base-url'
import { PLATFORM_PAGES, isPlatformHost } from '@/lib/platform-host'

/**
 * Sitemap do HOST que atende a request.
 *
 * `app/sitemap.ts` mora na raiz do App Router, então ele responde nos dois
 * mundos: no domínio da plataforma e no subdomínio de cada loja. Sem a
 * bifurcação abaixo, `https://{dominio}/sitemap.xml` anunciaria os produtos da
 * loja padrão como se fossem páginas da plataforma — as mesmas URLs que o
 * subdomínio já publica, agora duplicadas num domínio onde elas devolvem 301.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [baseUrl, headerList] = await Promise.all([getBaseUrl(), headers()])
  const host = headerList.get('x-forwarded-host') ?? headerList.get('host')

  if (isPlatformHost(host)) {
    // A MESMA lista que o proxy usa para decidir o que a raiz atende — uma
    // cópia aqui envelheceria calada, publicando um sitemap que esquece a
    // página nova ou anuncia uma que responde 301.
    return PLATFORM_PAGES.map((path) => ({
      url: path === '/' ? baseUrl : `${baseUrl}${path}`,
      lastModified: new Date(),
      changeFrequency: 'weekly' as const,
      priority: path === '/' ? 1.0 : 0.7,
    }))
  }

  const products = await productRepository
    .findAll({ onlyActive: true })
    .catch(() => [])

  const staticPages: MetadataRoute.Sitemap = [
    { url: baseUrl, lastModified: new Date(), changeFrequency: 'daily', priority: 1.0 },
    { url: `${baseUrl}/produtos`, lastModified: new Date(), changeFrequency: 'daily', priority: 0.9 },
    { url: `${baseUrl}/eventos`, lastModified: new Date(), changeFrequency: 'weekly', priority: 0.7 },
    { url: `${baseUrl}/sobre`, lastModified: new Date(), changeFrequency: 'monthly', priority: 0.5 },
  ]

  const productPages: MetadataRoute.Sitemap = products
    .filter((p) => p.slug)
    .map((p) => ({
      url: `${baseUrl}/produtos/${p.slug}`,
      lastModified: new Date(),
      changeFrequency: 'weekly' as const,
      priority: 0.8,
    }))

  return [...staticPages, ...productPages]
}
