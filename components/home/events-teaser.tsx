import { LocaleLink } from '@/components/i18n/locale-link'
import { useTranslations } from 'next-intl'
import type { Event } from '@/types/event'
import { SectionHeading } from '@/components/shared/section-heading'
import { EventCard } from '@/components/events/event-card'
import { Button } from '@/components/ui/button'

export function EventsTeaser({ events }: { events: Event[] }) {
  const t = useTranslations('storefront.home.events')
  if (events.length === 0) return null
  return (
    <section className="bg-secondary py-12 md:py-20">
      <div className="mx-auto max-w-6xl px-4">
        <SectionHeading
          eyebrow={t('eyebrow')}
          title={t('title')}
          description={t('subtitle')}
        />
        <div className="mt-8 grid gap-6 md:grid-cols-3">
          {events.map((event) => (
            <EventCard key={event.id} event={event} />
          ))}
        </div>
        <div className="mt-8 flex justify-center">
          <Button asChild size="lg" variant="outline">
            <LocaleLink href="/eventos">{t('seeAgenda')}</LocaleLink>
          </Button>
        </div>
      </div>
    </section>
  )
}
