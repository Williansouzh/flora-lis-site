import { CommercialManager } from '@/components/admin/commercial-manager'
import { tenantRepository } from '@/lib/repositories'
import { PlanUpgradeRequired } from '@/components/admin/plan-upgrade-required'
export default async function CommercialPage(){ const access=await tenantRepository.me(); return access.limits.allowCommercial ? <CommercialManager /> : <PlanUpgradeRequired feature="Assinaturas e propostas" plan={access.planLabel}/> }
