import { apiFetch } from '@/lib/api/client'
import { withAdminSession } from '@/lib/api/route-helpers'
import type { ApiV1RequestPath } from '@/lib/api/client'

export const GET = withAdminSession(async () =>
  Response.json(await apiFetch('/crm' as ApiV1RequestPath, { auth: 'admin' })),
)

export const POST = withAdminSession(async ({ request }) =>
  Response.json(await apiFetch('/crm/reminders' as ApiV1RequestPath, {
    method: 'POST',
    auth: 'admin',
    body: await request.json(),
  }), { status: 201 }),
)
