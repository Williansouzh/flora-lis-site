import { settingsRepository } from '@/lib/repositories'
import { AppearanceManager } from '@/components/admin/appearance-manager'

export const dynamic = 'force-dynamic'

export default async function AdminAppearancePage() {
  const settings = await settingsRepository.getAdmin()
  return <AppearanceManager initial={settings} />
}
