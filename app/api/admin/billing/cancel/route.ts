import { tenantRepository } from '@/lib/repositories'
import { withAdminSession } from '@/lib/api/route-helpers'

/** Cancela a assinatura Profissional (a API exige papel master). */
export const POST = withAdminSession(async () => {
  await tenantRepository.cancelSubscription()
  return { ok: true }
})
