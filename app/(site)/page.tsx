import { productRepository, eventRepository } from "@/lib/repositories"
import { Hero } from "@/components/home/hero"
import { StoriesCarousel } from "@/components/home/stories-carousel"
import { Collections } from "@/components/home/collections"
import { FeaturedProducts } from "@/components/home/featured-products"
import { EventsTeaser } from "@/components/home/events-teaser"
import { Testimonials } from "@/components/home/testimonials"

export default async function HomePage() {
  const [featured, events] = await Promise.all([
    productRepository.list({ featured: true }),
    eventRepository.listUpcoming(3),
  ])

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
