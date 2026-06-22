import Link from "next/link"
import { SectionHeading } from "@/components/shared/section-heading"
import { SmartImage } from "@/components/ui/smart-image"

const COLLECTIONS = [
  {
    label: "Buquês",
    href: "/produtos?categoria=buques",
    image: "/images/products/romance-eterno.png",
  },
  {
    label: "Arranjos",
    href: "/produtos?categoria=arranjos",
    image: "/images/products/arranjo-aurora.png",
  },
  {
    label: "Presentes",
    href: "/produtos?categoria=presentes",
    image: "/images/products/caixa-encanto.png",
  },
  {
    label: "Plantas",
    href: "/produtos?categoria=plantas",
    image: "/images/products/mini-suculentas.png",
  },
]

export function Collections() {
  return (
    <section className="bg-secondary py-12 md:py-20">
      <div className="mx-auto max-w-6xl px-4">
        <SectionHeading
          eyebrow="Para cada ocasião"
          title="Explore nossas coleções"
          description="Do romance ao reconforto, encontramos a flor certa para cada sentimento."
        />
        <div className="mt-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
          {COLLECTIONS.map((c) => (
            <Link
              key={c.label}
              href={c.href}
              className="group relative aspect-square overflow-hidden rounded-xl"
            >
              <SmartImage
                src={c.image || "/placeholder.svg"}
                alt={c.label}
                fill
                sizes="(max-width: 1024px) 50vw, 25vw"
                className="object-cover transition-transform duration-500 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-foreground/30 transition-colors group-hover:bg-foreground/45" />
              <span className="absolute inset-0 flex items-center justify-center font-serif text-2xl text-background">
                {c.label}
              </span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  )
}
