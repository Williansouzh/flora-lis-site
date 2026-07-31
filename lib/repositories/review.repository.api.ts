import { cachedGet, storeTag } from '@/lib/api/public-cache'

/** Avaliação em destaque da loja (seção de depoimento da home). */
export interface FeaturedReview {
  id: string
  customerName: string
  rating: number
  text: string
}

export class ApiReviewRepository {
  /** Melhor avaliação aprovada da loja, cacheada por tenant (`null` se não há). */
  async getFeaturedCached(host: string): Promise<FeaturedReview | null> {
    const { review } = await cachedGet<{ review: FeaturedReview | null }>(
      '/reviews/featured',
      host,
      storeTag(host),
    )
    return review
  }
}
