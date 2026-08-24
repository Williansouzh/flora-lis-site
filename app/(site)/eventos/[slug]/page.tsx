import { notFound } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import { LocaleLink } from '@/components/i18n/locale-link'
import type { Metadata } from 'next'
import { CalendarDays, MapPin, Users } from 'lucide-react'
import { SmartImage } from '@/components/ui/smart-image'
import { eventRepository } from '@/lib/repositories'
import { formatCurrency, formatDate } from '@/lib/utils/format'
import { EventRegistrationForm } from '@/components/events/event-registration-form'

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug } = await params
  const event = await eventRepository.findBySlug(slug)
  if (!event) return { title: 'Evento não encontrado' }
  return {
    title: event.title,
    description: event.shortDescription,
  }
}

export default async function EventDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const tp = await getTranslations('storefront.pages.events')
  const { slug } = await params
  const event = await eventRepository.findBySlug(slug)

  if (!event || !event.isActive) {
    notFound()
  }

  const remaining = event.capacity - event.registered
  const soldOut = remaining <= 0

  return (
    <article className="mx-auto max-w-5xl px-4 py-10 sm:py-14">
      <LocaleLink
        href="/eventos"
        className="text-sm text-muted-foreground hover:text-primary"
      >
        ← Voltar para eventos
      </LocaleLink>

      <div className="mt-6 grid gap-10 lg:grid-cols-[1.4fr_1fr]">
        <div>
          <div className="relative aspect-[3/2] overflow-hidden rounded-2xl bg-muted">
            <SmartImage
              src={event.image || '/placeholder.svg'}
              alt={event.title}
              fill
              sizes="(max-width: 1024px) 100vw, 60vw"
              className="object-cover"
              priority
            />
          </div>

          <h1 className="mt-6 font-heading text-3xl text-vinho sm:text-4xl text-balance">
            {event.title}
          </h1>

          <ul className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted-foreground">
            <li className="flex items-center gap-2">
              <CalendarDays className="size-4 text-primary" />
              {formatDate(event.date)}
            </li>
            <li className="flex items-center gap-2">
              <MapPin className="size-4 text-primary" />
              {event.location}
            </li>
            <li className="flex items-center gap-2">
              <Users className="size-4 text-primary" />
              {soldOut ? 'Esgotado' : `${remaining} vaga(s) restante(s)`}
            </li>
          </ul>

          <p className="mt-6 whitespace-pre-line leading-relaxed text-foreground/90">
            {event.description}
          </p>
        </div>

        <aside className="flex flex-col gap-4 lg:sticky lg:top-24 lg:self-start">
          <div className="rounded-xl border border-border bg-secondary/60 p-6 text-center">
            <p className="text-sm text-muted-foreground">{tp('investment')}</p>
            <p className="mt-1 font-heading text-3xl text-vinho">
              {event.price === 0 ? 'Gratuito' : formatCurrency(event.price)}
            </p>
          </div>
          <EventRegistrationForm eventId={event.id} soldOut={soldOut} />
        </aside>
      </div>
    </article>
  )
}
