import { type ProductCategory } from '@/types/product'
import {
  FLOWER_LABELS,
  flowerFor,
  type LoyaltyWallet,
} from '@/types/loyalty'
import { cn } from '@/lib/utils'
import { EmptyPlot, FlowerSvg } from './flower-svg'
import { useTranslations } from 'next-intl'

/** Cor de cada flor. Puxa as variáveis do tema — o jardim veste a loja. */
const FLOWER_COLORS: Record<string, string> = {
  rosa: 'var(--rosa)',
  girassol: 'var(--dourado)',
  orquidea: 'var(--vinho)',
  lavanda: 'var(--rosa-suave)',
  lirio: 'var(--card)',
  suculenta: 'var(--musgo)',
}

/** Quantos canteiros o jardim mostra: um por categoria do catálogo. */
const PLOTS: ProductCategory[] = [
  'romance',
  'buques',
  'eventos',
  'presentes',
  'cartoes',
]

/**
 * O "Jardim do Cliente": cada categoria já comprada vira uma flor plantada.
 *
 * O que o número de pontos não faz e isto faz: dar ao cliente uma razão
 * concreta para experimentar uma categoria que ele nunca comprou. Um saldo é
 * abstrato; um canteiro vazio no meio do jardim, não.
 *
 * Renderiza SEMPRE que a conta participa — inclusive com o jardim inteiro
 * vazio, que é o estado que mais convida.
 */
export function CustomerGarden({ wallet }: { wallet: LoyaltyWallet }) {
  const tc = useTranslations('products')
  const planted = new Set(wallet.account.flowerKinds)

  return (
    <section aria-labelledby="jardim-heading" className="mt-8">
      <h2 id="jardim-heading" className="font-serif text-xl text-vinho">
        Meu jardim
      </h2>
      <p className="mt-1 text-sm text-texto-suave">
        Cada tipo de flor que você leva daqui ganha um canteiro.{' '}
        {planted.size} de {PLOTS.length} plantados.
      </p>

      <ul className="mt-4 grid grid-cols-3 gap-3 sm:grid-cols-5">
        {PLOTS.map((category) => {
          const isPlanted = planted.has(category)
          const kind = flowerFor(category)
          return (
            <li
              key={category}
              className={cn(
                'flex flex-col items-center gap-2 rounded-xl border px-2 py-4 text-center',
                isPlanted
                  ? 'border-border bg-card'
                  : 'border-dashed border-border/70 bg-transparent text-texto-suave',
              )}
            >
              {isPlanted ? (
                <FlowerSvg kind={kind} color={FLOWER_COLORS[kind]} size={40} />
              ) : (
                <EmptyPlot size={40} />
              )}
              <span className="text-xs font-medium">
                {tc(`categories.${category}`)}
              </span>
              <span className="sr-only">
                {isPlanted
                  ? `${FLOWER_LABELS[kind]} plantada`
                  : 'canteiro ainda vazio'}
              </span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
