import { apiFetch } from '@/lib/api/client'

export type PaymentGateway = 'none' | 'mercadopago'

export interface AppSettings {
  giftCardPrice: number
  deliveryFee?: number
  alertEmails?: string
  paymentGateway?: PaymentGateway
  whatsappNumber?: string
  deliveryTimeCutoffHour?: number
}

/** Inclui o Access Token do MP — somente para uso admin no servidor. */
export interface AdminAppSettings extends AppSettings {
  mercadoPagoAccessToken?: string
}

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
