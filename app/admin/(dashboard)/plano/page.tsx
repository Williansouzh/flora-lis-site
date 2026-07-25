import { tenantRepository } from '@/lib/repositories'
import { PlanManager } from '@/components/admin/plan-manager'

export const dynamic = 'force-dynamic'

export default async function AdminPlanPage() {
  const [status, history] = await Promise.all([
    tenantRepository.billingStatus(),
    tenantRepository.billingHistory().catch(() => []),
  ])
  return <PlanManager status={status} history={history} />
}
