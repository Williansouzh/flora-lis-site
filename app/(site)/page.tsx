import { productRepository, eventRepository } from "@/lib/repositories"
import { Hero } from "@/components/home/hero"
import { StoriesCarousel } from "@/components/home/stories-carousel"
import { Collections } from "@/components/home/collections"
import { FeaturedProducts } from "@/components/home/featured-products"
import { EventsTeaser } from "@/components/home/events-teaser"
import { Testimonials } from "@/components/home/testimonials"

export default async function HomePage() {
  const [featured, allEvents] = await Promise.all([
    productRepository.findAll({ onlyActive: true, onlyFeatured: true }).catch(() => []),
    eventRepository.findAll(true).catch(() => []),
  ])
  const events = allEvents.slice(0, 3)

  return (
    <>
      <Hero />
      <StoriesCarousel />
      <Collections />
      <FeaturedProducts products={featured.slice(0, 4)} />
      <EventsTeaser events={events} />
      <Testimonials />
    </>
  )
}
