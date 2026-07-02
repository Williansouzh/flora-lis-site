import Link from "next/link"
import { Button } from "@/components/ui/button"
import { SmartImage } from "@/components/ui/smart-image"

interface HeroProps {
  title?: string
  subtitle?: string
  image?: string
}

export function Hero({ title, subtitle, image }: HeroProps) {
  return (
    <section className="relative overflow-hidden bg-secondary">
      <div className="mx-auto grid max-w-6xl items-center gap-8 px-4 py-12 md:grid-cols-2 md:gap-12 md:py-20">
        <div className="flex flex-col gap-6">
          <span className="text-xs font-medium uppercase tracking-[0.2em] text-primary">
            Floricultura artesanal
          </span>
          <h1 className="font-serif text-4xl leading-tight text-foreground text-balance md:text-6xl">
            {title?.trim() || "Flores que traduzem o que as palavras não alcançam"}
          </h1>
          <p className="max-w-md text-pretty leading-relaxed text-muted-foreground">
            {subtitle?.trim() ||
              "Buquês, arranjos e presentes criados à mão. Entregamos emoção com entrega no mesmo dia em toda a cidade."}
          </p>
          <div className="flex flex-wrap gap-3">
            <Button asChild size="lg">
              <Link href="/produtos">Ver coleção</Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href="/eventos">Eventos &amp; workshops</Link>
            </Button>
          </div>
        </div>

        <div className="relative aspect-[4/5] overflow-hidden rounded-xl shadow-lg md:aspect-[3/4]">
          <SmartImage
            src={image?.trim() || "/images/hero.png"}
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
