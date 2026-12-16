import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import { getTenantHost } from '@/lib/api/public-cache'
import { tenantRepository } from '@/lib/repositories'

export type PageMetaKey = 'products' | 'about' | 'events' | 'checkout'

/**
 * Título e descrição de uma página da vitrine com o NOME DA LOJA que atende a
 * request. Estes textos estavam fixos em "Flora & Lis", então o Google
 * indexava a descrição de uma loja nas páginas de todas as outras.
 */
export async function pageMetadata(key: PageMetaKey): Promise<Metadata> {
  const [t, store] = await Promise.all([
    getTranslations('storefront.pages.meta'),
    getTenantHost().then((host) => tenantRepository.currentCached(host)).catch(() => null),
  ])
  return {
    title: t(`${key}.title`),
    description: t(`${key}.description`, { store: store?.name ?? '' }).trim(),
  }
}
