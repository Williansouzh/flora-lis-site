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

/** Zona como a API .NET devolve: o CEP já vem formatado ("01310-100"). */
interface ApiDeliveryZone {
  id: string
  name: string
  zipStart: string | number
  zipEnd: string | number
  fee: number
  isActive: boolean
}

/** "01310-100" → 1310100. A tela guarda o CEP como inteiro e o formata na exibição. */
function cepToNumber(value: string | number): number {
  return typeof value === 'number' ? value : Number(value.replace(/\D/g, '')) || 0
}

function toZone(zone: ApiDeliveryZone): DeliveryZone {
  return { ...zone, zipStart: cepToNumber(zone.zipStart), zipEnd: cepToNumber(zone.zipEnd) }
}

export class ApiDeliveryZoneRepository {
  async findAll(): Promise<DeliveryZone[]> {
    const { deliveryZones } = await apiFetch<{ deliveryZones: ApiDeliveryZone[] }>(
      '/delivery-zones',
      { auth: 'admin' },
    )
    return (deliveryZones ?? []).map(toZone)
  }

  async create(data: DeliveryZoneInput): Promise<DeliveryZone> {
    const { deliveryZone } = await apiFetch<{ deliveryZone: ApiDeliveryZone }>(
      '/delivery-zones',
      { method: 'POST', body: data, auth: 'admin' },
    )
    return toZone(deliveryZone)
  }

  async update(id: string, data: Partial<DeliveryZoneInput>): Promise<DeliveryZone> {
    const { deliveryZone } = await apiFetch<{ deliveryZone: ApiDeliveryZone }>(
      `/delivery-zones/${id}`,
      { method: 'PUT', body: data, auth: 'admin' },
    )
    return toZone(deliveryZone)
  }

  async remove(id: string): Promise<void> {
    await apiFetch<void>(`/delivery-zones/${id}`, { method: 'DELETE', auth: 'admin' })
  }

  /** Cotação pública usada no checkout. */
  quote(cep: string): Promise<DeliveryQuote> {
    return apiFetch<DeliveryQuote>('/delivery-zones/quote', { query: { cep } })
  }
}
