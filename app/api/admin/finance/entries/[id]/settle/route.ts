import { apiFetch, type ApiV1RequestPath } from '@/lib/api/client'
import { withAdminSession } from '@/lib/api/route-helpers'
export const POST = withAdminSession<{ id: string }>(async ({ request, context }) => {
  const { id } = await context.params
  return apiFetch(`/finance/entries/${id}/settlements` as ApiV1RequestPath, {
    method: 'POST', auth: 'admin', body: await request.json(),
  })
})
