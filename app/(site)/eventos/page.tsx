import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import { eventRepository } from '@/lib/repositories'
import { EventCard } from '@/components/events/event-card'
import { SectionHeading } from '@/components/shared/section-heading'

export const metadata: Metadata = {
  title: 'Eventos e workshops',
  description:
    'Participe dos workshops, datas especiais e experiências florais da Flora & Lis.',
}

export default async function EventsPage() {
  const tp = await getTranslations('storefront.pages.events')
  const events = await eventRepository.findAll(true).catch(() => [])

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:py-16">
      <SectionHeading
        eyebrow="Agenda"
        title={tp('title')}
        description={tp('description')}
      />

      {events.length === 0 ? (
        <p className="mt-10 text-center text-muted-foreground">
          Nenhum evento agendado no momento. Volte em breve!
        </p>
      ) : (
        <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {events.map((event) => (
            <EventCard key={event.id} event={event} />
          ))}
        </div>
      )}
    </div>
  )
}
