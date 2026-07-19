import { apiFetch } from '@/lib/api/client'
import { withAdminSession } from '@/lib/api/route-helpers'

/**
 * BFF (admin): quantidade de produtos com estoque baixo no catálogo inteiro.
 *   GET /api/stock/low-count
 */
export const GET = withAdminSession(() =>
  apiFetch<{ count: number }>('/stock/low/count', { auth: 'admin' }),
)
