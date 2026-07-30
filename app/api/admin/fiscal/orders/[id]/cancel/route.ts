import { fiscalRepository } from '@/lib/repositories/fiscal.repository.api'
import { readJson, withAdminSession } from '@/lib/api/route-helpers'

export const POST = withAdminSession<{ id: string }>(async ({ request, context }) => {
  const { id } = await context.params
  const body = await readJson(request) as { reason?: string }
  return fiscalRepository.cancel(id, body.reason ?? '')
})
