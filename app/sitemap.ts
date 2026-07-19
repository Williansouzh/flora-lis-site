import type { MetadataRoute } from 'next'
import { productRepository } from '@/lib/repositories'
import { getBaseUrl } from '@/lib/utils/base-url'

/** Sitemap DA LOJA que atende a request (cada tenant tem o seu). */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [baseUrl, products] = await Promise.all([
    getBaseUrl(),
    productRepository.findAll({ onlyActive: true }).catch(() => []),
  ])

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
