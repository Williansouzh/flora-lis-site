import { apiFetch, type ApiV1RequestPath } from '@/lib/api/client'
import { withAdminSession } from '@/lib/api/route-helpers'
export const GET = withAdminSession(async ({ request }) => {
  const url = new URL(request.url)
  return apiFetch('/finance/entries' as ApiV1RequestPath, {
    auth: 'admin',
    query: { direction: url.searchParams.get('direction') ?? undefined, status: url.searchParams.get('status') ?? undefined },
  })
})
