import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))

const apiFetch = vi.hoisted(() => vi.fn())
vi.mock('@/lib/api/client', async () => ({
  ...(await vi.importActual<typeof import('@/lib/api/client')>('@/lib/api/client')),
  apiFetch: (...args: unknown[]) => apiFetch(...args),
}))

import { ApiOrderRepository } from './order.repository.api'

describe('ApiOrderRepository.findPublic', () => {
  const repository = new ApiOrderRepository()

  beforeEach(() => apiFetch.mockReset())

  it('devolve o pedido com o token da página, que a API não repete na leitura pública', async () => {
    apiFetch.mockResolvedValue({ order: { id: 'o1', status: 'em_preparo' } })
    await expect(repository.findPublic('o1', 'token-da-pagina')).resolves.toMatchObject({
      id: 'o1',
      accessToken: 'token-da-pagina',
    })
    expect(apiFetch).toHaveBeenCalledWith('/orders/o1', { query: { token: 'token-da-pagina' } })
  })

  it('mantém o token que a API já tenha devolvido', async () => {
    apiFetch.mockResolvedValue({ order: { id: 'o1', accessToken: 'da-api' } })
    await expect(repository.findPublic('o1', 'outro')).resolves.toMatchObject({ accessToken: 'da-api' })
  })
})
