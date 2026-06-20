import type { Product, ProductCategory, ProductInput } from '@/types/product'
import type { FloriEvent, FloriEventInput } from '@/types/event'
import type { Order, OrderInput, OrderStatus } from '@/types/order'
import type { AdminUser } from '@/types/user'

/**
 * Contratos da camada de acesso a dados (Repository Pattern).
 *
 * Toda leitura/escrita de dados passa por estas interfaces. As páginas e
 * Route Handlers dependem SOMENTE destas abstrações, nunca da implementação
 * concreta. Para migrar de mock para MongoDB, basta criar novas classes que
 * implementem estas interfaces (ex: MongoProductRepository) e trocá-las em
 * `lib/repositories/index.ts` — nada mais no app precisa mudar.
 */

export interface ProductFilter {
  category?: ProductCategory
  search?: string
  onlyActive?: boolean
  onlyFeatured?: boolean
}

export interface IProductRepository {
  findAll(filter?: ProductFilter): Promise<Product[]>
  findById(id: string): Promise<Product | null>
  findBySlug(slug: string): Promise<Product | null>
  create(input: ProductInput): Promise<Product>
  update(id: string, input: Partial<ProductInput>): Promise<Product | null>
  delete(id: string): Promise<boolean>
}

export interface IEventRepository {
  findAll(onlyActive?: boolean): Promise<FloriEvent[]>
  findById(id: string): Promise<FloriEvent | null>
  findBySlug(slug: string): Promise<FloriEvent | null>
  create(input: FloriEventInput): Promise<FloriEvent>
  update(id: string, input: Partial<FloriEventInput>): Promise<FloriEvent | null>
  delete(id: string): Promise<boolean>
  /** Incrementa as inscrições do evento; retorna o evento atualizado. */
  register(id: string): Promise<FloriEvent | null>
}

export interface IOrderRepository {
  findAll(): Promise<Order[]>
  findById(id: string): Promise<Order | null>
  create(input: OrderInput): Promise<Order>
  updateStatus(id: string, status: OrderStatus): Promise<Order | null>
}

export interface IUserRepository {
  findByEmail(email: string): Promise<AdminUser | null>
  findById(id: string): Promise<AdminUser | null>
}
