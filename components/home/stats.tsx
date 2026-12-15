import { ScrollReveal } from '@/components/ui/scroll-reveal'
import { useTranslations } from 'next-intl'
import { CountUp } from '@/components/ui/count-up'
import type { StorefrontStats } from '@/lib/repositories/metrics.repository.api'

interface Tile {
  value: number
  /** Casas decimais (só a nota de avaliação usa 1). */
  decimals?: number
  suffix?: string
  label: string
}

/**
 * Prova social com número REAL da loja.
 *
 * Duas regras que valem mais que o visual:
 *
 * 1. Nenhum valor é constante de template. Loja sem histórico não recebe
 *    número emprestado — a seção some.
 * 2. Cada bloco só aparece com dado suficiente para significar alguma coisa.
 *    "1 cliente atendido" ou "0 buquês entregues" é pior que silêncio: chama
 *    atenção justamente para o que a loja ainda não tem.
 */
export function Stats({
  stats,
  storeName,
}: {
  stats: StorefrontStats
  storeName?: string
}) {
  const t = useTranslations('storefront.home.stats')
  const tiles: Tile[] = []

  if (stats.deliveredOrders >= 10) {
    tiles.push({ value: stats.deliveredOrders, label: 'buquês entregues' })
  }
  if (stats.customersServed >= 10) {
    tiles.push({ value: stats.customersServed, label: 'clientes atendidos' })
  }
  // Média só convence com volume: 5,0 de uma avaliação não é reputação.
  if (stats.rating.count >= 5) {
    tiles.push({
      value: stats.rating.average,
      decimals: 1,
      label: `de ${stats.rating.count} avaliações`,
    })
  }
  if (stats.activeProducts >= 10) {
    tiles.push({ value: stats.activeProducts, label: 'arranjos no catálogo' })
  }

  // Menos de dois números não sustenta uma seção inteira da home.
  if (tiles.length < 2) return null

  return (
    <section className="section-py border-y border-border bg-creme-escuro">
      <ScrollReveal className="mx-auto max-w-7xl px-6 md:px-12">
        <p className="eyebrow mb-10 text-vinho md:mb-14 md:text-center">
          {storeName
            ? t('eyebrowWithStore', { store: storeName })
            : t('eyebrow')}
        </p>
        {/*
          Flex e não grid de 4 colunas: o número de blocos VARIA conforme o
          histórico da loja (de 2 a 4). Num grid fixo, duas métricas ficariam
          encostadas à esquerda com metade da seção vazia.
        */}
        <dl className="flex flex-wrap items-start justify-center gap-x-16 gap-y-10 md:gap-y-12">
          {tiles.map((tile, i) => (
            <div
              key={tile.label}
              className="flex min-w-[10rem] flex-1 basis-40 flex-col items-start text-left md:items-center md:text-center"
            >
              <dt className="sr-only">{tile.label}</dt>
              <dd className="font-heading text-[clamp(2.5rem,5vw,4rem)] font-light leading-none text-texto">
                <CountUp
                  value={tile.value}
                  decimals={tile.decimals}
                  delay={i * 120}
                />
              </dd>
              <p
                aria-hidden
                className="mt-4 text-micro font-medium uppercase tracking-caps-wide text-texto"
              >
                {tile.label}
              </p>
            </div>
          ))}
        </dl>
      </ScrollReveal>
    </section>
  )
}
