import { apiFetch } from '@/lib/api/client'

export interface AppSettings {
  giftCardPrice: number
  deliveryFee?: number
  alertEmails?: string
}

export class ApiSettingsRepository {
  async get(): Promise<AppSettings> {
    const { settings } = await apiFetch<{ settings: AppSettings }>('/settings')
    return settings
  }

  async update(data: Partial<AppSettings>): Promise<AppSettings> {
    const { settings } = await apiFetch<{ settings: AppSettings }>('/settings', {
      method: 'PUT',
      body: data,
      auth: 'admin',
    })
    return settings
  }
}
