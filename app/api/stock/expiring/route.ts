import { apiFetch } from '@/lib/api/client'
import { withAdminSession } from '@/lib/api/route-helpers'

/**
 * BFF de perecibilidade (admin): lotes que vencem nos próximos `days` dias.
 *   GET /api/stock/expiring?days=7
 */
export const GET = withAdminSession(({ request }) => {
  const days = new URL(request.url).searchParams.get('days') ?? '7'
  return apiFetch<{ lots: unknown[] }>(`/stock/expiring?days=${days}`, { auth: 'admin' })
})
