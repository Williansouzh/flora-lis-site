import { apiFetch } from '@/lib/api/client'
import { withAdminSession } from '@/lib/api/route-helpers'
import type { ApiV1RequestPath } from '@/lib/api/client'
export const GET = withAdminSession(async () => Response.json(await apiFetch('/commercial/admin' as ApiV1RequestPath, { auth: 'admin' })))
export const POST = withAdminSession(async ({ request }) => {
  const body = await request.json() as { kind?: string }
  const path = body.kind === 'proposal' ? '/commercial/admin/proposals' : '/commercial/admin/plans'
  const { kind: _, ...payload } = body
  return Response.json(await apiFetch(path as ApiV1RequestPath, { method: 'POST', auth: 'admin', body: payload }), { status: 201 })
})
