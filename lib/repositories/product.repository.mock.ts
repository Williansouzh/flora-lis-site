import type { Product, ProductInput } from '@/types/product'
import { productsSeed } from '@/lib/data/products.mock'
import { slugify } from '@/lib/utils/format'
import type { IProductRepository, ProductFilter } from './types'

/**
 * Implementação MOCK do ProductRepository (dados em memória).
 *
 * Para migrar: crie `product.repository.mongo.ts` implementando
 * `IProductRepository` com Mongoose/driver nativo e troque o export em
 * `lib/repositories/index.ts`.
 */
export class MockProductRepository implements IProductRepository {
  // Cópia mutável da semente. O estado vive enquanto o processo estiver ativo.
  private products: Product[] = productsSeed.map((p) => ({ ...p }))

  async findAll(filter: ProductFilter = {}): Promise<Product[]> {
    let result = [...this.products]

    if (filter.onlyActive) {
      result = result.filter((p) => p.isActive)
    }
    if (filter.onlyFeatured) {
      result = result.filter((p) => p.isFeatured)
    }
    if (filter.category) {
      result = result.filter((p) => p.category === filter.category)
    }
    if (filter.search) {
      const term = filter.search.toLowerCase().trim()
      result = result.filter(
        (p) =>
          p.name.toLowerCase().includes(term) ||
          p.description.toLowerCase().includes(term),
      )
    }

    return result.sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    )
  }

  async findById(id: string): Promise<Product | null> {
    return this.products.find((p) => p.id === id) ?? null
  }

  async findBySlug(slug: string): Promise<Product | null> {
    return this.products.find((p) => p.slug === slug) ?? null
  }

  async create(input: ProductInput): Promise<Product> {
    const now = new Date().toISOString()
    const product: Product = {
      ...input,
      id: `prod_${Date.now()}`,
      slug: input.slug?.trim() ? input.slug : slugify(input.name),
      createdAt: now,
      updatedAt: now,
    }
    this.products.push(product)
    return { ...product }
  }

  async update(
    id: string,
    input: Partial<ProductInput>,
  ): Promise<Product | null> {
    const index = this.products.findIndex((p) => p.id === id)
    if (index === -1) return null

    const current = this.products[index]
    const updated: Product = {
      ...current,
      ...input,
      slug:
        input.slug?.trim()
          ? input.slug
          : input.name
            ? slugify(input.name)
            : current.slug,
      updatedAt: new Date().toISOString(),
    }
    this.products[index] = updated
    return { ...updated }
  }

  async delete(id: string): Promise<boolean> {
    const before = this.products.length
    this.products = this.products.filter((p) => p.id !== id)
    return this.products.length < before
  }
}
