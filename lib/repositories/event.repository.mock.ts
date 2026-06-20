import type { FloriEvent, FloriEventInput } from '@/types/event'
import { eventsSeed } from '@/lib/data/events.mock'
import { slugify } from '@/lib/utils/format'
import type { IEventRepository } from './types'

export class MockEventRepository implements IEventRepository {
  private events: FloriEvent[] = eventsSeed.map((e) => ({ ...e }))

  async findAll(onlyActive = false): Promise<FloriEvent[]> {
    let result = [...this.events]
    if (onlyActive) result = result.filter((e) => e.isActive)
    return result.sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
    )
  }

  async findById(id: string): Promise<FloriEvent | null> {
    return this.events.find((e) => e.id === id) ?? null
  }

  async findBySlug(slug: string): Promise<FloriEvent | null> {
    return this.events.find((e) => e.slug === slug) ?? null
  }

  async create(input: FloriEventInput): Promise<FloriEvent> {
    const now = new Date().toISOString()
    const event: FloriEvent = {
      ...input,
      id: `evt_${Date.now()}`,
      slug: input.slug?.trim() ? input.slug : slugify(input.title),
      registered: 0,
      createdAt: now,
      updatedAt: now,
    }
    this.events.push(event)
    return { ...event }
  }

  async update(
    id: string,
    input: Partial<FloriEventInput>,
  ): Promise<FloriEvent | null> {
    const index = this.events.findIndex((e) => e.id === id)
    if (index === -1) return null
    const current = this.events[index]
    const updated: FloriEvent = {
      ...current,
      ...input,
      slug: input.slug?.trim()
        ? input.slug
        : input.title
          ? slugify(input.title)
          : current.slug,
      updatedAt: new Date().toISOString(),
    }
    this.events[index] = updated
    return { ...updated }
  }

  async delete(id: string): Promise<boolean> {
    const before = this.events.length
    this.events = this.events.filter((e) => e.id !== id)
    return this.events.length < before
  }

  async register(id: string): Promise<FloriEvent | null> {
    const index = this.events.findIndex((e) => e.id === id)
    if (index === -1) return null
    const current = this.events[index]
    if (current.registered >= current.capacity) {
      throw new Error('Evento esgotado.')
    }
    const updated: FloriEvent = {
      ...current,
      registered: current.registered + 1,
      updatedAt: new Date().toISOString(),
    }
    this.events[index] = updated
    return { ...updated }
  }
}
