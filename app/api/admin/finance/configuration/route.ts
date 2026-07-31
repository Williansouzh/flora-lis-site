import { apiFetch, type ApiV1RequestPath } from '@/lib/api/client'
import { withAdminSession } from '@/lib/api/route-helpers'
export const GET = withAdminSession(async () =>
  apiFetch('/finance/configuration' as ApiV1RequestPath, { auth: 'admin' }),
)
