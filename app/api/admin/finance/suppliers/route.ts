import { apiFetch, type ApiV1RequestPath } from '@/lib/api/client'
import { withAdminSession } from '@/lib/api/route-helpers'
export const GET = withAdminSession(async () =>
  apiFetch('/finance/suppliers' as ApiV1RequestPath, { auth: 'admin' }),
)
export const POST = withAdminSession(async ({ request }) =>
  apiFetch('/finance/suppliers' as ApiV1RequestPath, {
    method: 'POST', auth: 'admin', body: await request.json(),
  }),
)
