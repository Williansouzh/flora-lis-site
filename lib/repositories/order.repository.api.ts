import type { Order, OrderStatus } from '@/types/order'
import { apiFetch, ApiError } from '@/lib/api/client'
import type { IOrderRepository } from './types'

export class ApiOrderRepository implements IOrderRepository {
  async findAll(): Promise<Order[]> {
    const { orders } = await apiFetch<{ orders: Order[] }>('/orders', {
      auth: 'admin',
    })
    return orders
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
      return order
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
}
