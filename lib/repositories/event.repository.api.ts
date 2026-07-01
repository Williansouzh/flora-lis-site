import type { FloriEvent, FloriEventInput } from '@/types/event'
import { apiFetch, ApiError } from '@/lib/api/client'
import type {
  EventRegistrationInput,
  IEventRepository,
  PaginatedEvents,
} from './types'

export type { PaginatedEvents } from './types'

export class ApiEventRepository implements IEventRepository {
  async findAll(onlyActive = false): Promise<FloriEvent[]> {
    const { events } = await apiFetch<{ events: FloriEvent[] }>('/events', {
      query: { onlyActive: onlyActive || undefined },
    })
    return events
  }

  /** Página de eventos (admin — inclui inativos). */
  async findAllPaginated(
    query: { page?: number; limit?: number } = {},
  ): Promise<PaginatedEvents> {
    return apiFetch<PaginatedEvents>('/events', {
      auth: 'admin',
      query: { page: query.page ?? 1, limit: query.limit ?? 20 },
    })
  }

  async findBySlug(slug: string): Promise<FloriEvent | null> {
    try {
      const { event } = await apiFetch<{ event: FloriEvent }>(
        `/events/${encodeURIComponent(slug)}`,
      )
      return event
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) return null
      throw err
    }
  }

  async create(input: FloriEventInput): Promise<FloriEvent> {
    const { event } = await apiFetch<{ event: FloriEvent }>('/events', {
      method: 'POST',
      body: input,
      auth: 'admin',
    })
    return event
  }

  async update(
    id: string,
    input: Partial<FloriEventInput>,
  ): Promise<FloriEvent | null> {
    try {
      const { event } = await apiFetch<{ event: FloriEvent }>(`/events/${id}`, {
        method: 'PUT',
        body: input,
        auth: 'admin',
      })
      return event
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) return null
      throw err
    }
  }

  async delete(id: string): Promise<boolean> {
    try {
      await apiFetch(`/events/${id}`, { method: 'DELETE', auth: 'admin' })
      return true
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) return false
      throw err
    }
  }

  /** Propaga ApiError (409 esgotado / 404) para o Route Handler tratar. */
  async register(
    id: string,
    data: EventRegistrationInput,
  ): Promise<FloriEvent | null> {
    const { event } = await apiFetch<{ event: FloriEvent }>(
      `/events/${id}/registrations`,
      { method: 'POST', body: data },
    )
    return event
  }
}
