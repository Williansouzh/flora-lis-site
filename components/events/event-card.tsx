import Link from "next/link"
import { CalendarDays, MapPin } from "lucide-react"
import { SmartImage } from "@/components/ui/smart-image"
import type { Event } from "@/types/event"
import { formatCurrency, formatDate } from "@/lib/utils/format"
import { Badge } from "@/components/ui/badge"

export function EventCard({ event }: { event: Event }) {
  const soldOut = event.capacity - event.registered <= 0
  return (
    <article className="group flex flex-col overflow-hidden rounded-xl border border-border bg-card">
      <Link href={`/eventos/${event.slug}`} className="relative block aspect-[3/2] overflow-hidden bg-muted">
        <SmartImage
          src={event.image || "/placeholder.svg"}
          alt={event.title}
          fill
          sizes="(max-width: 768px) 100vw, 33vw"
          className="object-cover transition-transform duration-500 group-hover:scale-105"
        />
        {soldOut && (
          <Badge variant="esgotado" className="absolute left-3 top-3">
            Esgotado
          </Badge>
        )}
      </Link>
      <div className="flex flex-1 flex-col gap-3 p-5">
        <h3 className="font-serif text-xl text-foreground text-balance">
          <Link href={`/eventos/${event.slug}`} className="hover:text-primary">
            {event.title}
          </Link>
        </h3>
        <p className="line-clamp-2 text-sm leading-relaxed text-muted-foreground">{event.shortDescription}</p>
        <ul className="flex flex-col gap-1.5 text-sm text-muted-foreground">
          <li className="flex items-center gap-2">
            <CalendarDays className="h-4 w-4 text-primary" />
            {formatDate(event.date)}
          </li>
          <li className="flex items-center gap-2">
            <MapPin className="h-4 w-4 text-primary" />
            {event.location}
          </li>
        </ul>
        <div className="mt-auto flex items-center justify-between pt-2">
          <span className="font-serif text-lg text-foreground">
            {event.price === 0 ? "Gratuito" : formatCurrency(event.price)}
          </span>
          <Link href={`/eventos/${event.slug}`} className="text-sm font-medium text-primary hover:underline">
            Saber mais
          </Link>
        </div>
      </div>
    </article>
  )
}
