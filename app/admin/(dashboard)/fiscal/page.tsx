import { fiscalRepository } from '@/lib/repositories/fiscal.repository.api'
import { getTranslations } from 'next-intl/server'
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
  return (
    <div className="space-y-6">
      <AdminPageHeader title={tp('title')} description="NFC-e e NF-e configuráveis por loja, com transmissão assíncrona." action={<a
          href="/api/admin/exports/fiscal"
          className="inline-flex min-h-11 items-center rounded-lg border border-border px-4 text-sm font-semibold hover:bg-creme"
        >
          {tp('exportMonth')}
        </a>} />
      <FiscalManager initial={initial} />
    </div>
  )
}
