import { Quote } from "lucide-react"
import { SectionHeading } from "@/components/shared/section-heading"

const TESTIMONIALS = [
  {
    quote: "As flores chegaram impecáveis e minha mãe se emocionou. A Flora & Lis virou a floricultura oficial da família.",
    author: "Mariana Costa",
    role: "Cliente desde 2021",
  },
  {
    quote: "Encomendei um arranjo de última hora e mesmo assim entregaram no mesmo dia. Atendimento humano e atencioso.",
    author: "Rafael Mendes",
    role: "Pedido corporativo",
  },
  {
    quote: "O workshop de outono foi uma delícia. Saí com um arranjo lindo e várias ideias novas. Recomendo demais!",
    author: "Beatriz Almeida",
    role: "Participante de workshop",
  },
]

export function Testimonials() {
  return (
    <section className="bg-background py-12 md:py-20">
      <div className="mx-auto max-w-6xl px-4">
        <SectionHeading eyebrow="Quem recebe, sente" title="O que dizem nossos clientes" />
        <div className="mt-8 grid gap-6 md:grid-cols-3">
          {TESTIMONIALS.map((t) => (
            <blockquote key={t.author} className="flex flex-col gap-4 rounded-xl border border-border bg-card p-6">
              <Quote className="h-8 w-8 text-primary/40" aria-hidden />
              <p className="flex-1 text-pretty leading-relaxed text-foreground">{t.quote}</p>
              <footer>
                <p className="font-medium text-foreground">{t.author}</p>
                <p className="text-sm text-muted-foreground">{t.role}</p>
              </footer>
            </blockquote>
          ))}
        </div>
      </div>
    </section>
  )
}
