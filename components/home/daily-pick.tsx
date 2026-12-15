import { ArrowRight } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { LocaleLink } from '@/components/i18n/locale-link'
import { formatCurrency } from '@/lib/utils/format'
import { SmartImage } from '@/components/ui/smart-image'
import type { DailyPickResponse } from '@/lib/repositories/product.repository.api'
import { DailyPickCountdown } from './daily-pick-countdown'

/**
 * Faixa fina com o arranjo escolhido pela loja para o dia e o prazo real para
 * pedir com entrega hoje.
 *
 * A urgência aqui não é fabricada: o relógio conta até o mesmo horário de
 * corte que o checkout usa para decidir se ainda dá tempo de entregar. Passado
 * o prazo — ou sem produto escolhido — a API devolve vazio e a seção some, em
 * vez de reiniciar um contador que não significa nada.
 */
export function DailyPick({ pick }: { pick: DailyPickResponse }) {
  const t = useTranslations('storefront.home.dailyPick')
  const { product, availableUntil } = pick
  if (!product || !availableUntil) return null

  const price = product.discountPrice ?? product.price

  return (
    <section className="border-y border-border bg-creme-escuro">
      <div className="mx-auto flex max-w-7xl flex-col gap-6 px-6 py-6 md:flex-row md:items-center md:gap-10 md:px-12">
        <LocaleLink
          href={`/produtos/${product.slug}`}
          className="group flex flex-1 items-center gap-5"
        >
          <span className="relative block size-20 shrink-0 overflow-hidden bg-muted md:size-24">
            <SmartImage
              src={product.images[0] || '/placeholder.svg'}
              alt={product.name}
              fill
              sizes="96px"
              className="object-cover transition-transform duration-[800ms] ease-editorial group-hover:scale-[1.06]"
            />
          </span>

          <span className="flex min-w-0 flex-col gap-1">
            <span className="eyebrow text-vinho">{t('eyebrow')}</span>
            <span className="font-heading text-xl text-texto md:text-2xl">
              {product.name}
            </span>
            <span className="line-clamp-1 text-xs text-muted-foreground">
              {product.shortDescription}
            </span>
          </span>
        </LocaleLink>

        <div className="flex flex-wrap items-center gap-x-8 gap-y-4 md:gap-10">
          <DailyPickCountdown until={availableUntil} />

          <LocaleLink
            href={`/produtos/${product.slug}`}
            style={{ '--fill': 'var(--vinho-escuro)' } as React.CSSProperties}
            className="btn-fill group inline-flex shrink-0 items-center gap-3 bg-vinho px-7 py-3.5 text-micro uppercase tracking-caps text-primary-foreground transition-colors duration-500 ease-editorial"
          >
            {formatCurrency(price)}
            <ArrowRight
              className="size-3.5 transition-transform duration-300 ease-editorial group-hover:translate-x-1"
              strokeWidth={1.5}
            />
          </LocaleLink>
        </div>
      </div>
    </section>
  )
}
