import { apiFetch } from '@/lib/api/client'
import { cachedGet, storeTag } from '@/lib/api/public-cache'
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

  /** Leitura cacheada por tenant (storefront). `host` explícito na chave. */
  async getCached(host: string): Promise<AppSettings> {
    const { settings } = await cachedGet<{ settings: AppSettings }>(
      '/settings',
      host,
      storeTag(host),
    )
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
