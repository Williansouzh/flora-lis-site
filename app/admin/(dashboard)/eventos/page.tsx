import { eventRepository } from '@/lib/repositories'
import { EventsManager } from '@/components/admin/events-manager'

export const dynamic = 'force-dynamic'

export default async function AdminEventsPage() {
  const initial = await eventRepository.findAllPaginated({ page: 1, limit: 20 })
  return <EventsManager initial={initial} />
}
