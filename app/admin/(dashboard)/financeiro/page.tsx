import { FinanceManager } from '@/components/admin/finance-manager'
import { tenantRepository } from '@/lib/repositories'
import { PlanUpgradeRequired } from '@/components/admin/plan-upgrade-required'
export default async function FinancePage(){const access=await tenantRepository.me(); return access.limits.allowFinance ? <FinanceManager/> : <PlanUpgradeRequired feature="Financeiro, compras e fornecedores" plan={access.planLabel}/>}
