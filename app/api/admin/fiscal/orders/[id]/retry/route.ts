import { fiscalRepository } from '@/lib/repositories/fiscal.repository.api'
import { withAdminSession } from '@/lib/api/route-helpers'

export const POST = withAdminSession<{ id: string }>(async ({ context }) => {
  const { id } = await context.params
  return fiscalRepository.retry(id)
})
