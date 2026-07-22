import { Fragment, type ReactNode } from 'react'
import {
  eventRepository,
  metricsRepository,
  productRepository,
  settingsRepository,
  tenantRepository,
} from '@/lib/repositories'
import { mergeHomeSections, type HomeSectionKey } from '@/types/settings'
import { STORE_NAME } from '@/lib/constants'
import { Hero } from '@/components/home/hero'
import { Manifesto } from '@/components/home/manifesto'
import { DailyPick } from '@/components/home/daily-pick'
import { StoriesCarousel } from '@/components/home/stories-carousel'
import { Collections } from '@/components/home/collections'
import { Stats } from '@/components/home/stats'
import { FeaturedProducts } from '@/components/home/featured-products'
import { Process } from '@/components/home/process'
import { EventsTeaser } from '@/components/home/events-teaser'
import { Testimonials } from '@/components/home/testimonials'
import { HomeCta } from '@/components/home/cta'

export default async function HomePage() {
  const [featured, allEvents, settings, store, stats, dailyPick] = await Promise.all([
    productRepository.findAll({ onlyActive: true, onlyFeatured: true }).catch(() => []),
    eventRepository.findAll(true).catch(() => []),
    settingsRepository.get().catch(() => null),
    tenantRepository.current().catch(() => null),
    // Números da loja: falha aqui não pode derrubar a home — a seção some.
    metricsRepository.getStorefrontStats().catch(() => null),
    productRepository.dailyPick().catch(() => null),
  ])
  const events = allEvents.slice(0, 3)
  const theme = settings?.theme
  const storeName = store?.name ?? STORE_NAME

  // Ordem e visibilidade das seções vêm da configuração da loja (painel
  // "Aparência"), completadas com as seções lançadas depois do último salvamento.
  const sections = mergeHomeSections(settings?.homeSections)

  const render: Record<HomeSectionKey, () => ReactNode> = {
    hero: () => (
      <Hero
        title={theme?.heroTitle}
        subtitle={theme?.heroSubtitle}
        image={theme?.heroImage}
        style={theme?.heroStyle}
        storeName={storeName}
      />
    ),
    dailyPick: () => (dailyPick ? <DailyPick pick={dailyPick} /> : null),
    manifesto: () => <Manifesto author={storeName} />,
    collections: () => <Collections />,
    stats: () => (stats ? <Stats stats={stats} storeName={storeName} /> : null),
    featured: () => <FeaturedProducts products={featured.slice(0, 4)} />,
    process: () => <Process />,
    stories: () => <StoriesCarousel storeName={storeName} />,
    events: () => <EventsTeaser events={events} />,
    testimonials: () => <Testimonials />,
    cta: () => <HomeCta storeName={storeName} />,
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
