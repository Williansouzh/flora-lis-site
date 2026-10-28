import type { Product, ProductInput } from '@/types/product'
import type { FloriEvent, FloriEventInput } from '@/types/event'
import type { Order, OrderStatus } from '@/types/order'

/**
 * Contratos da camada de acesso a dados (Repository Pattern).
 *
 * As páginas e Route Handlers dependem SOMENTE destas abstrações. A
 * implementação concreta (`*.repository.api.ts`) conversa com a API NestJS via
 * HTTP — trocá-la por outra fonte não exige mudar nenhuma tela.
 */

export interface ProductFilter {
  category?: string
  collection?: string
  search?: string
  /** Faixa de preço em centavos (preço efetivo, com desconto). */
  minPrice?: number
  maxPrice?: number
  onlyActive?: boolean
  onlyFeatured?: boolean
  page?: number
  limit?: number
}

export interface PaginatedProductsResult {
  products: Product[]
  total: number
  page: number
  limit: number
  pages: number
}

export interface AdminProductsQuery {
  page?: number
  limit?: number
  search?: string
  category?: string
  onlyActive?: boolean
}

/** Arranjo do dia + prazo ABSOLUTO para pedir (null quando não há). */
export interface DailyPickResponse {
  product: Product | null
  availableUntil: string | null
}

export interface IProductRepository {
  findAll(filter?: ProductFilter): Promise<Product[]>
  findAllPaginated(filter?: ProductFilter): Promise<PaginatedProductsResult>
  /** Lista para o painel admin (inclui `cost`); exige sessão de admin. */
  findAllForAdmin(): Promise<Product[]>
  /** Página para o painel admin (inclui `cost`), com busca opcional. */
  findAllForAdminPaginated(
    query?: AdminProductsQuery,
  ): Promise<PaginatedProductsResult>
  findBySlug(slug: string): Promise<Product | null>
  /** Arranjo do dia da vitrine + prazo absoluto (rota pública). */
  dailyPick(): Promise<DailyPickResponse>
  create(input: ProductInput): Promise<Product>
  update(id: string, input: Partial<ProductInput>): Promise<Product | null>
  delete(id: string): Promise<boolean>
}

/** Dados de uma inscrição pública em evento. */
export interface EventRegistrationInput {
  name: string
  phone: string
  email?: string
}

export interface PaginatedEvents {
  events: FloriEvent[]
  total: number
  page: number
  limit: number
  pages: number
}

export interface IEventRepository {
  findAll(onlyActive?: boolean): Promise<FloriEvent[]>
  /** Página de eventos (admin — inclui inativos). */
  findAllPaginated(query?: { page?: number; limit?: number }): Promise<PaginatedEvents>
  findBySlug(slug: string): Promise<FloriEvent | null>
  create(input: FloriEventInput): Promise<FloriEvent>
  update(id: string, input: Partial<FloriEventInput>): Promise<FloriEvent | null>
  delete(id: string): Promise<boolean>
  /** Inscreve um participante; retorna o evento atualizado. */
  register(id: string, data: EventRegistrationInput): Promise<FloriEvent | null>
}

export interface PaginatedOrders {
  orders: Order[]
  total: number
  page: number
  limit: number
  pages: number
}

export interface OrdersQuery {
  page?: number
  limit?: number
  status?: OrderStatus | 'todos'
  search?: string
  /** Faixa de valor total do pedido, em centavos. */
  minTotal?: number
  maxTotal?: number
}

export interface IOrderRepository {
  findAll(): Promise<Order[]>
  /** Listagem paginada (admin), com filtro por status e busca por cliente. */
  findAllPaginated(query?: OrdersQuery): Promise<PaginatedOrders>
  /** Leitura por admin (exige sessão de admin). */
  findById(id: string): Promise<Order | null>
  /** Leitura pública da página de sucesso, autorizada pelo token do pedido. */
  findPublic(id: string, token: string): Promise<Order | null>
  updateStatus(id: string, status: OrderStatus): Promise<Order | null>
  /** Devolução com reembolso parcial (gateway ou manual) + retorno ao estoque. */
  refund(id: string, body: PartialRefundBody): Promise<Order>
  /** Substituição de um item do pedido. */
  substitute(id: string, body: SubstitutionBody): Promise<Order>
  /** Venda no balcão (PDV): cria um pedido já pago. */
  createPosSale(body: PosSaleBody): Promise<Order>
  /** Envia a foto do buquê pronto para o cliente aprovar. */
  sendBouquetPreview(id: string, body: { photoUrl: string; note?: string }): Promise<Order>
  /** Libera o despacho sem esperar a aprovação do cliente. */
  releaseBouquet(id: string): Promise<Order>
  /** Resposta do cliente à foto, autorizada pelo token do pedido. */
  decideBouquet(
    id: string,
    body: { token: string; approve: boolean; comment?: string },
  ): Promise<Order>
}

export interface PosSaleBody {
  items: { productId: string; variantLabel?: string | null; quantity: number }[]
  payments: { method: string; amount: number }[]
  discount?: number
  customerName?: string
  customerPhone?: string
  fiscal?: boolean
  buyerCnpj?: string
}

export interface PartialRefundBody {
  amount: number
  reason: string
  items?: { productId: string; quantity: number }[]
  restock?: boolean
}

export interface SubstitutionBody {
  originalProductId: string
  substituteProductId: string
  quantity: number
  reason: string
  restockOriginal?: boolean
}
