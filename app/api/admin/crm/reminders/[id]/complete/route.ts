import { apiFetch } from '@/lib/api/client'
import { withAdminSession } from '@/lib/api/route-helpers'
import type { ApiV1RequestPath } from '@/lib/api/client'

export const POST = withAdminSession<{ id: string }>(async ({ context }) => {
  const { id } = await context.params
  return Response.json(await apiFetch(`/crm/reminders/${id}/complete` as ApiV1RequestPath, {
    method: 'POST',
    auth: 'admin',
  }))
})
