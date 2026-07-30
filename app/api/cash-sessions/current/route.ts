import { withPosSession } from '@/lib/api/route-helpers'
import { cashSessionRepository } from '@/lib/repositories'

export const GET = withPosSession(async () => ({
  session: await cashSessionRepository.current(),
}))
