import { fiscalFileResponse, fiscalRepository } from '@/lib/repositories/fiscal.repository.api'
import { withAdminSession } from '@/lib/api/route-helpers'

export const GET = withAdminSession<{ id: string }>(async ({ context }) => {
  const { id } = await context.params
  return fiscalFileResponse(await fiscalRepository.xml(id))
})
