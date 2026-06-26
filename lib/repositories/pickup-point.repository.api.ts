import type { PickupPoint, PickupPointInput } from '@/types/pickup-point'
import { apiFetch, ApiError } from '@/lib/api/client'

/**
 * Pontos de retirada sobre a API NestJS. A lista pública (checkout) usa a rota
 * aberta; gestão (inclui inativos) e escrita exigem token de admin.
 */
export class ApiPickupPointRepository {
  async findAllActive(): Promise<PickupPoint[]> {
    const { pickupPoints } = await apiFetch<{ pickupPoints: PickupPoint[] }>(
      '/pickup-points',
    )
    return pickupPoints
  }

  async findAllForAdmin(): Promise<PickupPoint[]> {
    const { pickupPoints } = await apiFetch<{ pickupPoints: PickupPoint[] }>(
      '/pickup-points/manage',
      { auth: 'admin' },
    )
    return pickupPoints
  }

  async create(input: PickupPointInput): Promise<PickupPoint> {
    const { pickupPoint } = await apiFetch<{ pickupPoint: PickupPoint }>(
      '/pickup-points',
      { method: 'POST', body: input, auth: 'admin' },
    )
    return pickupPoint
  }

  async update(
    id: string,
    input: Partial<PickupPointInput>,
  ): Promise<PickupPoint | null> {
    try {
      const { pickupPoint } = await apiFetch<{ pickupPoint: PickupPoint }>(
        `/pickup-points/${id}`,
        { method: 'PUT', body: input, auth: 'admin' },
      )
      return pickupPoint
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) return null
      throw err
    }
  }

  async delete(id: string): Promise<boolean> {
    try {
      await apiFetch(`/pickup-points/${id}`, { method: 'DELETE', auth: 'admin' })
      return true
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) return false
      throw err
    }
  }
}
