import { apiFetch } from '@/lib/api/client'

export interface DeliveryZone {
  id: string
  name: string
  /** CEP como inteiro (ex.: 1310100 = 01310-100). */
  zipStart: number
  zipEnd: number
  /** Taxa em centavos. */
  fee: number
  isActive: boolean
}

export interface DeliveryZoneInput {
  name: string
  zipStart: string
  zipEnd: string
  fee: number
  isActive?: boolean
}

export interface DeliveryQuote {
  fee: number
  zoneName: string | null
}

export class ApiDeliveryZoneRepository {
  async findAll(): Promise<DeliveryZone[]> {
    const { zones } = await apiFetch<{ zones: DeliveryZone[] }>('/delivery-zones', {
      auth: 'admin',
    })
    return zones
  }

  create(data: DeliveryZoneInput): Promise<DeliveryZone> {
    return apiFetch<DeliveryZone>('/delivery-zones', {
      method: 'POST',
      body: data,
      auth: 'admin',
    })
  }

  update(id: string, data: Partial<DeliveryZoneInput>): Promise<DeliveryZone> {
    return apiFetch<DeliveryZone>(`/delivery-zones/${id}`, {
      method: 'PUT',
      body: data,
      auth: 'admin',
    })
  }

  async remove(id: string): Promise<void> {
    await apiFetch<void>(`/delivery-zones/${id}`, { method: 'DELETE', auth: 'admin' })
  }

  /** Cotação pública usada no checkout. */
  quote(cep: string): Promise<DeliveryQuote> {
    return apiFetch<DeliveryQuote>('/delivery-zones/quote', { query: { cep } })
  }
}
