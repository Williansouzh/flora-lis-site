import { fiscalFileResponse, fiscalRepository } from '@/lib/repositories/fiscal.repository.api'
import { withAdminSession } from '@/lib/api/route-helpers'

export const GET = withAdminSession(async ({ request }) =>
  fiscalFileResponse(await fiscalRepository.exportXml(new URL(request.url).searchParams.get('month') ?? '')),
)
