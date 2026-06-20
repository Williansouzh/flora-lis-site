/**
 * Forma (shape) idêntica ao documento futuro do MongoDB.
 * `price` em centavos; `price === 0` significa evento gratuito.
 * `capacity`/`registered` controlam as vagas dos workshops.
 */
export interface Event {
  id: string
  slug: string
  title: string
  shortDescription: string
  description: string
  date: string // ISO date
  location: string
  image: string
  price: number
  capacity: number
  registered: number
  isActive: boolean
  createdAt: string
  updatedAt: string
}

/** Campos aceitos ao criar/atualizar um evento (sem metadados gerados). */
export type EventInput = Omit<
  Event,
  'id' | 'createdAt' | 'updatedAt' | 'registered' | 'slug'
> & {
  slug?: string
}

/** Aliases de compatibilidade usados pela camada de repositórios. */
export type FloriEvent = Event
export type FloriEventInput = EventInput
