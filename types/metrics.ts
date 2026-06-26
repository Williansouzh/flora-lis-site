import type { OrderStatus } from './order'

/** KPIs consolidados de estoque e vendas (espelha o contrato da API). */
export interface StockMetrics {
  period: { days: number; since: string }
  sales: {
    orders: number
    revenue: number
    cogs: number
    profit: number
    margin: number // fração 0–1
  }
  movements: { entrada: number; venda: number; perda: number; ajuste: number }
  inventory: {
    products: number
    units: number
    valuationCost: number
    valuationRetail: number
    lowStock: number
    outOfStock: number
  }
  expiring: { lots: number; units: number }
  ordersByStatus: Partial<Record<OrderStatus, number>>
}
