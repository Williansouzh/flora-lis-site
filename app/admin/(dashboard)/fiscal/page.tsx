import { fiscalRepository } from '@/lib/repositories/fiscal.repository.api'
import { getTranslations } from 'next-intl/server'
import { FiscalExport } from '@/components/admin/fiscal-export'
import { FiscalManager } from '@/components/admin/fiscal-manager'
import { tenantRepository } from '@/lib/repositories'
import { PlanUpgradeRequired } from '@/components/admin/plan-upgrade-required'
import { AdminPageHeader } from '@/components/admin/admin-page-header'

export const dynamic = 'force-dynamic'
export default async function FiscalPage() {
  const tp = await getTranslations('admin.shell.pages.fiscalPage')
  const access = await tenantRepository.me()
  if (!access.limits.allowFiscal)
    return (
      <PlanUpgradeRequired
        feature="Emissão fiscal NF-e e NFC-e"
        plan={access.planLabel}
      />
    )
  const initial = await fiscalRepository.get()
  // 'en-CA' formata como AAAA-MM-DD.
  const currentMonth = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }).slice(0, 7)
  return (
    <div className="space-y-6">
      <AdminPageHeader title={tp('title')} description="NFC-e e NF-e configuráveis por loja, com transmissão assíncrona." action={<FiscalExport currentMonth={currentMonth} />} />
      <FiscalManager initial={initial} />
    </div>
  )
}
