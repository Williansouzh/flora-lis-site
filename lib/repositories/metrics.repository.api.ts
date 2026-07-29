import type { StockMetrics } from '@/types/metrics'
import { apiFetch } from '@/lib/api/client'

/** Números públicos da loja exibidos na vitrine (nenhum identifica pessoas). */
export interface StorefrontStats {
  deliveredOrders: number
  customersServed: number
  activeProducts: number
  rating: { average: number; count: number }
}

export interface DailyRevenuePoint {
  date: string
  revenue: number
  orders: number
}

export type FunnelStageKey =
  | 'view_product'
  | 'add_to_cart'
  | 'begin_checkout'
  | 'purchase'

export interface FunnelStage {
  key: FunnelStageKey
  label: string
  count: number
}

export interface FunnelSummary {
  days: number
  stages: FunnelStage[]
  conversion: number
  gmv: number
}

/**
 * Leitura dos KPIs da API NestJS (rota protegida de admin). Mantém o mesmo
 * padrão de repositório do resto do app: a UI não conhece o transporte HTTP.
 */
export class ApiMetricsRepository {
  /** Rota PÚBLICA — a vitrine não tem sessão de admin. */
  getStorefrontStats(): Promise<StorefrontStats> {
    return apiFetch<StorefrontStats>('/storefront-stats')
  }

  getOverview(days = 30): Promise<StockMetrics> {
    return apiFetch<StockMetrics>('/metrics', {
      auth: 'admin',
      query: { days: String(days) },
    })
  }

  async getDailyRevenue(days = 30): Promise<DailyRevenuePoint[]> {
    const { data } = await apiFetch<{ data: DailyRevenuePoint[] }>('/metrics/revenue-chart', {
      auth: 'admin',
      query: { days: String(days) },
    })
    return data
  }

  getFunnel(days = 30): Promise<FunnelSummary> {
    return apiFetch<FunnelSummary>('/metrics/funnel', {
      auth: 'admin',
      query: { days: String(days) },
    })
  }
}
