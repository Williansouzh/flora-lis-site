import { cashSessionRepository, settingsRepository, tenantRepository } from '@/lib/repositories'
import { PdvTerminal } from '@/components/admin/pdv/pdv-terminal'
import { StoreThemeStyle } from '@/components/site/store-theme-style'
import { fiscalRepository } from '@/lib/repositories/fiscal.repository.api'
import { PlanUpgradeRequired } from '@/components/admin/plan-upgrade-required'

export const dynamic = 'force-dynamic'

export default async function PdvPage() {
  const access = await tenantRepository.me()
  if (!access.limits.allowPdv) return <PlanUpgradeRequired feature="PDV e caixa" plan={access.planLabel} />
  const [caixa, settings, fiscal, tenant] = await Promise.all([
    cashSessionRepository.current().catch(() => null),
    settingsRepository.getAdmin().catch(() => null),
    fiscalRepository.get().catch(() => null),
    tenantRepository.current().catch(() => null),
  ])

  return (
    <>
      <StoreThemeStyle theme={settings?.theme} />
      <PdvTerminal
        cashSession={caixa?.status === 'open' ? caixa : null}
        fiscalAvailable={Boolean(fiscal?.allowed && fiscal.profile?.enabled && !fiscal.profile.draftMode)}
        fiscalDefault={Boolean(fiscal?.profile?.pdvFiscalDefault)}
        logoUrl={settings?.theme?.logoUrl}
        storeName={tenant?.name}
        orderFields={settings?.orderFields}
      />
    </>
  )
}
