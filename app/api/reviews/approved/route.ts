import { apiFetch } from '@/lib/api/client'
import { withAdminSession } from '@/lib/api/route-helpers'

export const GET = withAdminSession(({ request }) => {
  const { searchParams } = new URL(request.url)
  return apiFetch(
    `/reviews/approved?page=${searchParams.get('page') ?? 1}&limit=${searchParams.get('limit') ?? 20}`,
    { auth: 'admin' },
  )
})
