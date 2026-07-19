import Link from "next/link"
import { Button } from "@/components/ui/button"
import { SmartImage } from "@/components/ui/smart-image"
import type { HeroStyle } from "@/types/settings"

interface HeroProps {
  title?: string
  subtitle?: string
  image?: string
  style?: HeroStyle
}

const DEFAULT_TITLE = "Flores que traduzem o que as palavras não alcançam"
const DEFAULT_SUBTITLE =
  "Buquês, arranjos e presentes criados à mão. Entregamos emoção com entrega no mesmo dia em toda a cidade."

function HeroActions() {
  return (
    <div className="flex flex-wrap gap-3">
      <Button asChild size="lg">
        <Link href="/produtos">Ver coleção</Link>
      </Button>
      <Button asChild size="lg" variant="outline">
        <Link href="/eventos">Eventos &amp; workshops</Link>
      </Button>
    </div>
  )
}

export function Hero({ title, subtitle, image, style = "padrao" }: HeroProps) {
  const heading = title?.trim() || DEFAULT_TITLE
  const description = subtitle?.trim() || DEFAULT_SUBTITLE
  const heroImage = image?.trim() || "/images/hero.png"

  if (style === "imersivo") {
    return (
      <section className="relative flex min-h-[70vh] items-center overflow-hidden">
        <SmartImage
          src={heroImage}
          alt="Arranjos florais da loja"
          fill
          priority
          sizes="100vw"
          className="object-cover"
        />
        {/* Gradiente para manter o contraste do texto sobre qualquer foto. */}
        <div className="absolute inset-0 bg-gradient-to-r from-black/60 via-black/35 to-transparent" />
        <div className="relative mx-auto w-full max-w-6xl px-4 py-20 md:px-6">
          <div className="flex max-w-xl flex-col gap-6">
            <span className="text-xs font-medium uppercase tracking-[0.2em] text-white/85">
              Floricultura artesanal
            </span>
            <h1 className="font-serif text-4xl leading-tight text-white text-balance md:text-6xl">
              {heading}
            </h1>
            <p className="text-pretty leading-relaxed text-white/85">{description}</p>
            <HeroActions />
          </div>
        </div>
      </section>
    )
  }

  return (
    <section className="relative overflow-hidden bg-secondary">
      <div className="mx-auto grid max-w-6xl items-center gap-8 px-4 py-12 md:grid-cols-2 md:gap-12 md:py-20">
        <div className="flex flex-col gap-6">
          <span className="text-xs font-medium uppercase tracking-[0.2em] text-primary">
            Floricultura artesanal
          </span>
          <h1 className="font-serif text-4xl leading-tight text-foreground text-balance md:text-6xl">
            {heading}
          </h1>
          <p className="max-w-md text-pretty leading-relaxed text-muted-foreground">
            {description}
          </p>
          <HeroActions />
        </div>

        <div className="relative aspect-[4/5] overflow-hidden rounded-xl shadow-lg md:aspect-[3/4]">
          <SmartImage
            src={heroImage}
            alt="Arranjos florais da loja"
            fill
            priority
            sizes="(max-width: 768px) 100vw, 50vw"
            className="object-cover"
          />
        </div>
      </div>
    </section>
  )
}
