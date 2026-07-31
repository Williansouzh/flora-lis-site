"use client"

import { useRef } from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { SectionHeading } from "@/components/shared/section-heading"
import { SmartImage } from "@/components/ui/smart-image"
import type { StoriesLayout } from "@/types/settings"

interface Story {
  id: string
  title: string
  image: string
  caption: string
}

const STORIES: Story[] = [
  {
    id: "1",
    title: "Pedido de casamento",
    image: "/images/products/romance-eterno.png",
    caption: "Cem rosas vermelhas para um sim inesquecível.",
  },
  {
    id: "2",
    title: "Nova mamãe",
    image: "/images/products/arranjo-aurora.png",
    caption: "Tons pastel para celebrar a chegada da Alice.",
  },
  {
    id: "3",
    title: "Aniversário de 80 anos",
    image: "/images/products/buque-primavera.png",
    caption: "Cores vivas para uma vida cheia de histórias.",
  },
  {
    id: "4",
    title: "Homenagem serena",
    image: "/images/products/coroa-serena.png",
    caption: "Despedida com delicadeza e respeito.",
  },
  {
    id: "5",
    title: "Só porque sim",
    image: "/images/products/jardim-de-lis.png",
    caption: "Lírios brancos para alegrar uma quarta-feira.",
  },
]

/** Um card de história — reusado pelo carrossel e pela esteira. */
function StoryFigure({ story, hidden = false }: { story: Story; hidden?: boolean }) {
  return (
    <figure
      aria-hidden={hidden || undefined}
      className="relative aspect-[3/4] w-64 flex-none snap-start overflow-hidden rounded-xl"
    >
      <SmartImage
        src={story.image || "/placeholder.svg"}
        alt={hidden ? "" : story.title}
        fill
        sizes="256px"
        className="object-cover"
      />
      <figcaption className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-foreground/80 to-transparent p-4">
        <p className="font-serif text-lg text-background">{story.title}</p>
        <p className="text-sm text-background/80">{story.caption}</p>
      </figcaption>
    </figure>
  )
}

/**
 * `storeName` vem do tenant: o título desta seção citava "Flora & Lis" fixo,
 * o que fazia TODAS as lojas do SaaS anunciarem a marca de outra floricultura.
 *
 * `layout` (painel Aparência): `carousel` = rolagem manual com setas (controle
 * do visitante); `marquee` = esteira contínua e lenta que pausa no hover. A
 * esteira duplica os itens para o loop não "pular"; a 2ª cópia é aria-hidden.
 */
export function StoriesCarousel({
  storeName,
  layout = "carousel",
  images = [],
}: {
  storeName?: string
  layout?: StoriesLayout
  images?: string[]
}) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const isMarquee = layout === "marquee"
  const stories = STORIES.map((story, index) => ({
    ...story,
    image: images[index] || story.image,
  }))

  const scroll = (direction: "left" | "right") => {
    const el = scrollRef.current
    if (!el) return
    const amount = el.clientWidth * 0.8
    el.scrollBy({ left: direction === "left" ? -amount : amount, behavior: "smooth" })
  }

  return (
    <section className="bg-background py-12 md:py-20">
      <div className="mx-auto max-w-6xl px-4">
        <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <SectionHeading
            align="left"
            eyebrow="Histórias que florescem"
            title={storeName ? `Momentos entregues pela ${storeName}` : "Momentos que entregamos"}
            description="Cada arranjo carrega uma história. Veja alguns dos momentos que tivemos a honra de tornar mais bonitos."
          />
          {!isMarquee && (
            <div className="hidden gap-2 md:flex">
              <button
                type="button"
                onClick={() => scroll("left")}
                aria-label="Anterior"
                className="flex h-10 w-10 items-center justify-center rounded-full border border-border text-foreground transition-colors hover:bg-secondary"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => scroll("right")}
                aria-label="Próximo"
                className="flex h-10 w-10 items-center justify-center rounded-full border border-border text-foreground transition-colors hover:bg-secondary"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </div>
          )}
        </div>
      </div>

      {isMarquee ? (
        <div
          className="stories-marquee mt-8 overflow-hidden"
          role="region"
          aria-label="Histórias de clientes"
        >
          <div className="stories-marquee__track flex w-max gap-4 pl-4">
            {stories.map((story) => (
              <StoryFigure key={story.id} story={story} />
            ))}
            {stories.map((story) => (
              <StoryFigure key={`dup-${story.id}`} story={story} hidden />
            ))}
          </div>
        </div>
      ) : (
        <div className="mx-auto max-w-6xl px-4">
          <div
            ref={scrollRef}
            tabIndex={0}
            role="region"
            aria-label="Histórias de clientes"
            className="mt-8 flex snap-x snap-mandatory gap-4 overflow-x-auto pb-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {stories.map((story) => (
              <StoryFigure key={story.id} story={story} />
            ))}
          </div>
        </div>
      )}
    </section>
  )
}
