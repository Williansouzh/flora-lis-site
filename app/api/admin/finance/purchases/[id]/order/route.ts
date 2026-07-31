import { apiFetch, type ApiV1RequestPath } from '@/lib/api/client'
import { withAdminSession } from '@/lib/api/route-helpers'
export const POST = withAdminSession<{ id: string }>(async ({ context }) => {
  const { id } = await context.params
  return apiFetch(`/finance/purchases/${id}/order` as ApiV1RequestPath, { method: 'POST', auth: 'admin' })
})
