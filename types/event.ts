export interface FloriEvent {
  id: string
  slug: string
  title: string
  description: string
  date: string // ISO date
  location?: string
  coverImage: string
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export type FloriEventInput = Omit<
  FloriEvent,
  'id' | 'createdAt' | 'updatedAt' | 'slug'
> & {
  slug?: string
}
