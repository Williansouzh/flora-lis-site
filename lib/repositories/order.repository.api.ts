import type { Order, OrderStatus } from '@/types/order'
import { apiFetch, ApiError } from '@/lib/api/client'
import type {
  IOrderRepository,
  OrdersQuery,
  PaginatedOrders,
  PartialRefundBody,
  PosSaleBody,
  SubstitutionBody,
} from './types'

export type {
  OrdersQuery,
  PaginatedOrders,
  PartialRefundBody,
  PosSaleBody,
  SubstitutionBody,
} from './types'

export class ApiOrderRepository implements IOrderRepository {
  async findAll(): Promise<Order[]> {
    const { orders } = await apiFetch<{ orders: Order[] }>('/orders', {
      auth: 'admin',
    })
    return orders
  }

  /** Página de pedidos (admin), com filtro por status e busca por cliente. */
  async findAllPaginated(query: OrdersQuery = {}): Promise<PaginatedOrders> {
    return apiFetch<PaginatedOrders>('/orders', {
      auth: 'admin',
      query: {
        page: query.page ?? 1,
        limit: query.limit ?? 20,
        status:
          query.status && query.status !== 'todos' ? query.status : undefined,
        search: query.search?.trim() || undefined,
        minTotal: query.minTotal,
        maxTotal: query.maxTotal,
      },
    })
  }

  async findById(id: string): Promise<Order | null> {
    try {
      const { order } = await apiFetch<{ order: Order }>(`/orders/${id}`, {
        auth: 'admin',
      })
      return order
    } catch (err) {
      if (err instanceof ApiError && (err.status === 404 || err.status === 401))
        return null
      throw err
    }
  }

  async findPublic(id: string, token: string): Promise<Order | null> {
    try {
      const { order } = await apiFetch<{ order: Order }>(`/orders/${id}`, {
        query: { token },
      })
      // A API não devolve o token na leitura pública. Quem acompanha precisa dele na
      // própria página para aprovar a foto do buquê e para recarregar o pedido.
      return { ...order, accessToken: order.accessToken ?? token }
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) return null
      throw err
    }
  }

  async updateStatus(id: string, status: OrderStatus): Promise<Order | null> {
    try {
      const { order } = await apiFetch<{ order: Order }>(
        `/orders/${id}/status`,
        { method: 'PATCH', body: { status }, auth: 'admin' },
      )
      return order
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) return null
      throw err
    }
  }

  /** Devolução: reembolso parcial (gateway/manual) + retorno opcional ao estoque. */
  async refund(id: string, body: PartialRefundBody): Promise<Order> {
    const { order } = await apiFetch<{ order: Order }>(
      `/orders/${id}/resolutions/refund`,
      { method: 'POST', body, auth: 'admin' },
    )
    return order
  }

  /** Substituição de um item do pedido. */
  async substitute(id: string, body: SubstitutionBody): Promise<Order> {
    const { order } = await apiFetch<{ order: Order }>(
      `/orders/${id}/resolutions/substitution`,
      { method: 'POST', body, auth: 'admin' },
    )
    return order
  }

  async sendBouquetPreview(
    id: string,
    body: { photoUrl: string; note?: string },
  ): Promise<Order> {
    const { order } = await apiFetch<{ order: Order }>(
      `/orders/${id}/bouquet-previews`,
      { method: 'POST', body, auth: 'admin' },
    )
    return order
  }

  async releaseBouquet(id: string): Promise<Order> {
    const { order } = await apiFetch<{ order: Order }>(
      `/orders/${id}/bouquet-previews/release`,
      { method: 'POST', auth: 'admin' },
    )
    return order
  }

  /** Público: a API confere o token do acompanhamento. */
  async decideBouquet(
    id: string,
    body: { token: string; approve: boolean; comment?: string },
  ): Promise<Order> {
    const { order } = await apiFetch<{ order: Order }>(
      `/orders/${id}/bouquet-previews/decision`,
      { method: 'POST', body },
    )
    return order
  }

  /** Venda no balcão (PDV): cria um pedido já pago com baixa de estoque. */
  async createPosSale(body: PosSaleBody): Promise<Order> {
    const { order } = await apiFetch<{ order: Order }>('/orders/pos', {
      method: 'POST',
      body,
      auth: 'admin',
    })
    return order
  }
}
