import type { MetadataRoute } from 'next'
import { productRepository } from '@/lib/repositories'

const BASE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://floraelis.com.br'

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const products = await productRepository.findAll({ onlyActive: true }).catch(() => [])

  const staticPages: MetadataRoute.Sitemap = [
    { url: BASE_URL, lastModified: new Date(), changeFrequency: 'daily', priority: 1.0 },
    { url: `${BASE_URL}/produtos`, lastModified: new Date(), changeFrequency: 'daily', priority: 0.9 },
    { url: `${BASE_URL}/eventos`, lastModified: new Date(), changeFrequency: 'weekly', priority: 0.7 },
    { url: `${BASE_URL}/sobre`, lastModified: new Date(), changeFrequency: 'monthly', priority: 0.5 },
  ]

  const productPages: MetadataRoute.Sitemap = products
    .filter((p) => p.slug)
    .map((p) => ({
      url: `${BASE_URL}/produtos/${p.slug}`,
      lastModified: new Date(),
      changeFrequency: 'weekly' as const,
      priority: 0.8,
    }))

  return [...staticPages, ...productPages]
}
