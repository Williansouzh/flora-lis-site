import Image from 'next/image'
import { useTranslations } from 'next-intl'
import { deriveFlowerTheme } from '@/lib/flower-theme'
import { flowerGradient } from '@/components/home/flower-backdrop'
import { cn } from '@/lib/utils'

/**
 * Cada funcionalidade vira um painel que cobre o anterior ao rolar: pilha de
 * cartas feita só com `position: sticky`, então funciona sem JS e, sem
 * animação, vira uma lista de painéis. Cada painel tem o PRÓPRIO buquê e a
 * própria cor (a mesma técnica que a Floruna entrega às lojas).
 *
 * A entrada do texto e do buquê (classes `.stack-*` em globals.css) usa
 * `animation-timeline: view()` onde o navegador suporta; no resto, o painel
 * aparece pronto.
 */
const PANELS = [
  { key: 'whiteLabel', src: '/images/bouquets/peonias.webp', alt: 'Buquê de peônias rosa em papel translúcido', accent: '#e8a9bb' },
  { key: 'payment', src: '/images/bouquets/rosas-amarelas.webp', alt: 'Buquê de rosas amarelas com laço de cetim', accent: '#b8860b' },
  { key: 'delivery', src: '/images/bouquets/lavanda.webp', alt: 'Buquê de lavanda com laço lavanda', accent: '#5d4391' },
  { key: 'stock', src: '/images/bouquets/orquideas.webp', alt: 'Buquê de orquídeas lilás em papel fosco', accent: '#7b5aa6' },
  { key: 'events', src: '/images/bouquets/rosas-vermelhas.webp', alt: 'Buquê de rosas vermelhas com laço de cetim', accent: '#8a1534' },
  { key: 'whatsapp', src: '/images/bouquets/rosas-brancas.webp', alt: 'Buquê de rosas brancas com laço verde-sálvia', accent: '#34584a' },
] as const

export function PlatformFeatureStack() {
  const t = useTranslations('platform.features')
  return (
    <section aria-labelledby="recursos" className="px-3 pb-3 pt-14 md:px-6 md:pb-6 md:pt-[5.3rem]">
      <div className="mx-auto mb-8 max-w-7xl px-2 md:mb-12 md:px-6">
        <p className="text-micro font-bold uppercase tracking-caps">{t('eyebrow')}</p>
        <h2
          id="recursos"
          className="mt-[1.125rem] max-w-3xl font-heading text-[clamp(2rem,3.6vw,3.25rem)]"
        >
          {t('title')}
        </h2>
      </div>

      <div className="mx-auto max-w-[96rem]">
        {PANELS.map((p, i) => {
          const theme = deriveFlowerTheme(p.accent)
          const words = t(`${p.key}.title`).split(' ')
          const flip = i % 2 === 1
          return (
            <article
              key={p.key}
              data-flower-mode={theme.mode}
              className="stack-panel relative isolate mb-3 grid min-h-[min(34rem,calc(100svh-8.5rem))] overflow-clip rounded-[1.25rem] md:mb-5 md:min-h-[min(40rem,calc(100svh-8rem))] md:grid-cols-2 md:rounded-[1.75rem]"
              style={{
                background: flowerGradient(theme),
                color: theme.ink,
                position: 'sticky',
                top: `calc(var(--stack-top) + ${i} * var(--stack-step))`,
              }}
            >
              <div
                className={cn(
                  'relative z-10 flex flex-col justify-end gap-4 p-6 md:justify-center md:gap-6 md:p-14 lg:p-20',
                  flip && 'md:order-2',
                )}
              >
                <span aria-hidden className="font-heading text-xl md:text-2xl" style={{ color: theme.accent }}>
                  {String(i + 1).padStart(2, '0')} / {String(PANELS.length).padStart(2, '0')}
                </span>
                <h3 className="max-w-[16ch] font-heading text-[clamp(2.1rem,4.6vw,4.4rem)] leading-[1.04] text-inherit">
                  {words.map((w, wi) => (
                    <span key={`${w}-${wi}`} className="stack-word inline-block" style={{ ['--i' as string]: wi }}>
                      {w}
                      {wi < words.length - 1 ? ' ' : ''}
                    </span>
                  ))}
                </h3>
                <p className="max-w-[26rem] text-[0.9375rem] leading-[1.6] opacity-90 md:text-lg">
                  {t(`${p.key}.description`)}
                </p>
              </div>

              <div className={cn('relative min-h-[34svh] md:min-h-0', flip && 'md:order-1')}>
                <div className="stack-bouquet absolute inset-x-[4%] inset-y-[2%] md:inset-[6%]">
                  <Image
                    src={p.src}
                    alt={p.alt}
                    fill
                    sizes="(max-width: 768px) 90vw, 46vw"
                    className="object-contain [filter:drop-shadow(0_28px_30px_rgba(0,0,0,0.28))]"
                  />
                </div>
              </div>
            </article>
          )
        })}
      </div>
    </section>
  )
}
