import { apiFetch } from '@/lib/api/client'
import type { AdminAppSettings, AppSettings } from '@/types/settings'

// Re-export para compatibilidade com importadores server-side existentes.
export type {
  AdminAppSettings,
  AppSettings,
  HomeSection,
  HomeSectionKey,
  PaymentGateway,
  StoreTheme,
} from '@/types/settings'
export { HOME_SECTION_KEYS, HOME_SECTION_LABELS } from '@/types/settings'

export class ApiSettingsRepository {
  async get(): Promise<AppSettings> {
    const { settings } = await apiFetch<{ settings: AppSettings }>('/settings')
    return settings
  }

  async getAdmin(): Promise<AdminAppSettings> {
    const { settings } = await apiFetch<{ settings: AdminAppSettings }>('/settings/admin', {
      auth: 'admin',
    })
    return settings
  }

  async update(data: Partial<AdminAppSettings>): Promise<AppSettings> {
    const { settings } = await apiFetch<{ settings: AppSettings }>('/settings', {
      method: 'PUT',
      body: data,
      auth: 'admin',
    })
    return settings
  }
}
