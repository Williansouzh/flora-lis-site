import { eventRepository } from '@/lib/repositories'
import { EventsManager } from '@/components/admin/events-manager'

export const dynamic = 'force-dynamic'

export default async function AdminEventsPage() {
  const events = await eventRepository.findAll()
  return <EventsManager initial={events} />
}
