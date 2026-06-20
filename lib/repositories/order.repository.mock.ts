import type { Order, OrderInput, OrderStatus } from '@/types/order'
import type { IOrderRepository } from './types'

export class MockOrderRepository implements IOrderRepository {
  private orders: Order[] = []

  async findAll(): Promise<Order[]> {
    return [...this.orders].sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    )
  }

  async findById(id: string): Promise<Order | null> {
    return this.orders.find((o) => o.id === id) ?? null
  }

  async create(input: OrderInput): Promise<Order> {
    const order: Order = {
      ...input,
      id: `ord_${Date.now()}`,
      status: 'pendente',
      createdAt: new Date().toISOString(),
    }
    this.orders.push(order)
    return { ...order }
  }

  async updateStatus(id: string, status: OrderStatus): Promise<Order | null> {
    const index = this.orders.findIndex((o) => o.id === id)
    if (index === -1) return null
    this.orders[index] = { ...this.orders[index], status }
    return { ...this.orders[index] }
  }
}
