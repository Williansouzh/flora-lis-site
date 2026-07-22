import { settingsRepository, tenantRepository } from '@/lib/repositories'
import { SettingsManager } from '@/components/admin/settings-manager'
import { DomainManager } from '@/components/admin/domain-manager'

export const dynamic = 'force-dynamic'

export default async function AdminSettingsPage() {
  // O domínio próprio não é obrigatório para a página funcionar: se a consulta
  // falhar, o restante das configurações continua editável.
  const [settings, domain, tenant] = await Promise.all([
    settingsRepository.getAdmin(),
    tenantRepository.domainStatus().catch(() => ({ domain: null })),
    tenantRepository.me().catch(() => null),
  ])

  return (
    <div className="flex flex-col gap-8">
      <SettingsManager initial={settings} />
      <DomainManager
        initial={domain}
        allowed={tenant?.limits.allowCustomDomain ?? false}
      />
    </div>
  )
}
