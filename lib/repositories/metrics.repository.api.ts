import type { StockMetrics } from '@/types/metrics'
import { apiFetch } from '@/lib/api/client'

/**
 * Leitura dos KPIs da API NestJS (rota protegida de admin). Mantém o mesmo
 * padrão de repositório do resto do app: a UI não conhece o transporte HTTP.
 */
export class ApiMetricsRepository {
  getOverview(days = 30): Promise<StockMetrics> {
    return apiFetch<StockMetrics>('/metrics', {
      auth: 'admin',
      query: { days: String(days) },
    })
  }
}
