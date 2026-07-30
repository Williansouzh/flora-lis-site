import { apiFetch } from '@/lib/api/client'
import { withAdminSession } from '@/lib/api/route-helpers'
import type { ApiV1RequestPath } from '@/lib/api/client'

export const GET = withAdminSession(async () => {
  const config = await apiFetch('/integrations' as ApiV1RequestPath, { auth: 'admin' })
  return Response.json(config)
})

export const PUT = withAdminSession(async ({ request }) => {
  const body = await request.json()
  const config = await apiFetch('/integrations' as ApiV1RequestPath, { method: 'PUT', auth: 'admin', body })
  return Response.json(config)
})
