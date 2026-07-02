import { tenantRepository } from '@/lib/repositories'
import { PlanManager } from '@/components/admin/plan-manager'

export const dynamic = 'force-dynamic'

export default async function AdminPlanPage() {
  const status = await tenantRepository.billingStatus()
  return <PlanManager status={status} />
}
