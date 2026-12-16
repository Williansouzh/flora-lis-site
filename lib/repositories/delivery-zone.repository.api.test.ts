import { beforeEach, describe, expect, it, vi } from 'vitest'

const apiFetch = vi.fn()
vi.mock('@/lib/api/client', () => ({ apiFetch: (...args: unknown[]) => apiFetch(...args) }))

import { ApiDeliveryZoneRepository } from './delivery-zone.repository.api'

// Formato real da API .NET: chaves `deliveryZones`/`deliveryZone` e CEP já formatado.
const apiZone = {
  id: 'z1',
  name: 'Centro',
  zipStart: '01000-000',
  zipEnd: '01999-999',
  fee: 1500,
  isActive: true,
}
const zone = { ...apiZone, zipStart: 1000000, zipEnd: 1999999 }

describe('ApiDeliveryZoneRepository', () => {
  const repository = new ApiDeliveryZoneRepository()

  beforeEach(() => apiFetch.mockReset())

  it('lista as zonas com o CEP como inteiro', async () => {
    apiFetch.mockResolvedValue({ deliveryZones: [apiZone] })
    await expect(repository.findAll()).resolves.toEqual([zone])
  })

  it('lista vazia quando a API não traz zonas', async () => {
    apiFetch.mockResolvedValue({})
    await expect(repository.findAll()).resolves.toEqual([])
  })

  it('cria e atualiza lendo a zona do envelope', async () => {
    apiFetch.mockResolvedValue({ deliveryZone: apiZone })
    await expect(
      repository.create({ name: 'Centro', zipStart: '01000-000', zipEnd: '01999-999', fee: 1500 }),
    ).resolves.toEqual(zone)
    await expect(repository.update('z1', { fee: 1500 })).resolves.toEqual(zone)
  })
})
