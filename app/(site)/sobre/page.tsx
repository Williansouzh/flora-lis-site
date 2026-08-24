import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import { LocaleLink } from '@/components/i18n/locale-link'
import { SectionHeading } from '@/components/shared/section-heading'
import { Button } from '@/components/ui/button'
import { SmartImage } from '@/components/ui/smart-image'
import { ScrollReveal } from '@/components/ui/scroll-reveal'

export const metadata: Metadata = {
  title: 'Sobre',
  description:
    'Conheça a história da Flora & Lis, floricultura artesanal feita com afeto.',
}

const values = [
  {
    title: 'Flores frescas',
    description:
      'Selecionamos as melhores flores todos os dias, direto de produtores locais de confiança.',
  },
  {
    title: 'Feito à mão',
    description:
      'Cada arranjo é montado individualmente, no dia da entrega, com cuidado de quem ama o ofício.',
  },
  {
    title: 'Com afeto',
    description:
      'Mais do que flores, entregamos emoção. Cada detalhe é pensado para tocar quem recebe.',
  },
]

export default async function SobrePage() {
  const tp = await getTranslations('storefront.pages.about')
  return (
    <div className="mx-auto max-w-6xl px-4 py-12 md:px-6 md:py-16">
      <div className="grid items-center gap-10 md:grid-cols-2">
        <div className="flex flex-col gap-5">
          <SectionHeading
            align="left"
            eyebrow={tp('eyebrow')}
            title={tp('title')}
          />
          <p className="text-pretty leading-relaxed text-muted-foreground">
            A Flora &amp; Lis nasceu do desejo de transformar momentos comuns em
            memórias inesquecíveis. Desde 2021, montamos buquês, arranjos e
            presentes que traduzem o que as palavras nem sempre alcançam.
          </p>
          <p className="text-pretty leading-relaxed text-muted-foreground">
            Nosso ateliê é um espaço de criação onde cada flor é escolhida a
            dedo. Trabalhamos com produtores locais e levamos a sério o
            compromisso de entregar frescor, beleza e emoção em cada pedido.
          </p>
          <div>
            <Button asChild size="lg">
              <LocaleLink href="/produtos">{tp('cta')}</LocaleLink>
            </Button>
          </div>
        </div>

        <ScrollReveal
          variant="clip"
          className="relative aspect-[4/3] overflow-hidden bg-muted"
        >
          <SmartImage
            src="/images/sobre.png"
            alt={tp('imageAlt')}
            fill
            sizes="(max-width: 768px) 100vw, 50vw"
            className="parallax-media object-cover"
          />
        </ScrollReveal>
      </div>

      <div className="mt-20 grid gap-6 md:grid-cols-3">
        {values.map((value) => (
          <div key={value.title} className="border border-border bg-card p-6">
            <h3 className="font-serif text-xl text-foreground">
              {value.title}
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              {value.description}
            </p>
          </div>
        ))}
      </div>
    </div>
  )
}
