import type { Product, ProductInput } from '@/types/product'
import { apiFetch, ApiError } from '@/lib/api/client'
import type {
  AdminProductsQuery,
  DailyPickResponse,
  IProductRepository,
  PaginatedProductsResult,
  ProductFilter,
} from './types'

export type { AdminProductsQuery, DailyPickResponse, PaginatedProductsResult } from './types'


/**
 * Implementação do ProductRepository sobre a API NestJS. As operações de
 * escrita encaminham o token de admin (cookie httpOnly) como Bearer.
 */
export class ApiProductRepository implements IProductRepository {
  /** Arranjo do dia da vitrine (rota pública). */
  dailyPick(): Promise<DailyPickResponse> {
    return apiFetch<DailyPickResponse>('/daily-pick')
  }

  async findAll(filter: ProductFilter = {}): Promise<Product[]> {
    const { products } = await apiFetch<{ products: Product[] }>('/products', {
      query: {
        onlyActive: filter.onlyActive,
        onlyFeatured: filter.onlyFeatured,
        category: filter.category,
        collection: filter.collection,
        search: filter.search,
      },
    })
    return products
  }

  async findAllPaginated(filter: ProductFilter = {}): Promise<PaginatedProductsResult> {
    return apiFetch<PaginatedProductsResult>('/products', {
      query: {
        onlyActive: filter.onlyActive,
        onlyFeatured: filter.onlyFeatured,
        category: filter.category,
        collection: filter.collection,
        search: filter.search,
        minPrice: filter.minPrice,
        maxPrice: filter.maxPrice,
        page: filter.page,
        limit: filter.limit,
      },
    })
  }

  async findAllForAdmin(): Promise<Product[]> {
    const { products } = await apiFetch<{ products: Product[] }>(
      '/products/manage',
      { auth: 'admin' },
    )
    return products
  }

  /** Página para o painel admin (inclui `cost`), com busca opcional. */
  async findAllForAdminPaginated(
    query: AdminProductsQuery = {},
  ): Promise<PaginatedProductsResult> {
    return apiFetch<PaginatedProductsResult>('/products/manage', {
      auth: 'admin',
      query: {
        page: query.page ?? 1,
        limit: query.limit ?? 20,
        search: query.search?.trim() || undefined,
        category: query.category,
        onlyActive: query.onlyActive,
      },
    })
  }

  async findBySlug(slug: string): Promise<Product | null> {
    try {
      const { product } = await apiFetch<{ product: Product }>(
        `/products/${encodeURIComponent(slug)}`,
      )
      return product
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) return null
      throw err
    }
  }

  async create(input: ProductInput): Promise<Product> {
    const { product } = await apiFetch<{ product: Product }>('/products', {
      method: 'POST',
      body: input,
      auth: 'admin',
    })
    return product
  }

  async update(
    id: string,
    input: Partial<ProductInput>,
  ): Promise<Product | null> {
    try {
      const { product } = await apiFetch<{ product: Product }>(
        `/products/${id}`,
        { method: 'PUT', body: input, auth: 'admin' },
      )
      return product
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) return null
      throw err
    }
  }

  async delete(id: string): Promise<boolean> {
    try {
      await apiFetch(`/products/${id}`, { method: 'DELETE', auth: 'admin' })
      return true
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) return false
      throw err
    }
  }
}
