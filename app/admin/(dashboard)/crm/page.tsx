import { CrmManager } from '@/components/admin/crm-manager'
import { tenantRepository } from '@/lib/repositories'
import { PlanUpgradeRequired } from '@/components/admin/plan-upgrade-required'
export default async function CrmPage() { const access=await tenantRepository.me(); return access.limits.allowCrm ? <CrmManager /> : <PlanUpgradeRequired feature="CRM e lembretes" plan={access.planLabel}/> }
