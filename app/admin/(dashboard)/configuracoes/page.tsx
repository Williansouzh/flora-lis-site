import { settingsRepository } from '@/lib/repositories'
import { SettingsManager } from '@/components/admin/settings-manager'

export const dynamic = 'force-dynamic'

export default async function AdminSettingsPage() {
  const settings = await settingsRepository.getAdmin()
  return <SettingsManager initial={settings} />
}
