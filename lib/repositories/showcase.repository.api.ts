import { apiFetch } from '@/lib/api/client'
import type { ShowcaseItem, ShowcaseItemInput } from '@/types/showcase'

/**
 * Vitrines de exemplo da landing. Leitura pública (`listPublic`); a gestão é
 * do superadmin (auth admin → JWT superadmin exigido pela API).
 */
export class ApiShowcaseRepository {
  /** Carrossel público da /plataforma. */
  async listPublic(): Promise<ShowcaseItem[]> {
    const { items } = await apiFetch<{ items: ShowcaseItem[] }>('/showcase')
    return items
  }

  async listAll(): Promise<ShowcaseItem[]> {
    const { items } = await apiFetch<{ items: ShowcaseItem[] }>('/showcase/all', {
      auth: 'admin',
    })
    return items
  }

  async create(input: ShowcaseItemInput): Promise<ShowcaseItem> {
    const { item } = await apiFetch<{ item: ShowcaseItem }>('/showcase', {
      method: 'POST',
      body: input,
      auth: 'admin',
    })
    return item
  }

  async update(id: string, input: ShowcaseItemInput): Promise<ShowcaseItem> {
    const { item } = await apiFetch<{ item: ShowcaseItem }>(`/showcase/${id}`, {
      method: 'PUT',
      body: input,
      auth: 'admin',
    })
    return item
  }

  async delete(id: string): Promise<boolean> {
    await apiFetch(`/showcase/${id}`, { method: 'DELETE', auth: 'admin' })
    return true
  }
}
