import { Fragment, type ReactNode } from "react"
import {
  eventRepository,
  productRepository,
  settingsRepository,
} from "@/lib/repositories"
import { HOME_SECTION_KEYS, type HomeSectionKey } from "@/types/settings"
import { Hero } from "@/components/home/hero"
import { StoriesCarousel } from "@/components/home/stories-carousel"
import { Collections } from "@/components/home/collections"
import { FeaturedProducts } from "@/components/home/featured-products"
import { EventsTeaser } from "@/components/home/events-teaser"
import { Testimonials } from "@/components/home/testimonials"

export default async function HomePage() {
  const [featured, allEvents, settings] = await Promise.all([
    productRepository.findAll({ onlyActive: true, onlyFeatured: true }).catch(() => []),
    eventRepository.findAll(true).catch(() => []),
    settingsRepository.get().catch(() => null),
  ])
  const events = allEvents.slice(0, 3)
  const theme = settings?.theme

  // Ordem e visibilidade das seções vêm da configuração da loja (painel
  // "Aparência"); sem configuração, todas na ordem padrão.
  const sections =
    settings?.homeSections?.length
      ? settings.homeSections
      : HOME_SECTION_KEYS.map((key) => ({ key, enabled: true }))

  const render: Record<HomeSectionKey, () => ReactNode> = {
    hero: () => (
      <Hero
        title={theme?.heroTitle}
        subtitle={theme?.heroSubtitle}
        image={theme?.heroImage}
        style={theme?.heroStyle}
      />
    ),
    stories: () => <StoriesCarousel />,
    collections: () => <Collections />,
    featured: () => <FeaturedProducts products={featured.slice(0, 4)} />,
    events: () => <EventsTeaser events={events} />,
    testimonials: () => <Testimonials />,
  }

  return (
    <>
      {sections
        .filter((s) => s.enabled && s.key in render)
        .map((s) => (
          <Fragment key={s.key}>{render[s.key]()}</Fragment>
        ))}
    </>
  )
}
