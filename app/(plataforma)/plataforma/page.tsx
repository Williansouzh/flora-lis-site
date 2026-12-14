import Link from 'next/link'
import { getTranslations } from 'next-intl/server'
import { ArrowUpRight } from 'lucide-react'
import { showcaseRepository, tenantRepository } from '@/lib/repositories'
import {
  PlatformCta,
  PlatformFaq,
  PlatformPlans,
  platformButton,
} from '@/components/platform/platform-sections'
import { PlatformFeatureStack } from '@/components/platform/feature-stack'
import { ScrollMarquee } from '@/components/ui/scroll-marquee'
import { ScrollPhone, type PhoneStep } from '@/components/platform/scroll-phone'
import { BloomHero, type BloomBouquet } from '@/components/platform/bloom-hero'
import { StoreShowcase } from '@/components/platform/store-showcase'
import { PLATFORM_BASE } from '@/lib/platform-host'

export const dynamic = 'force-dynamic'

/** Faixa de tipografia gigante entre o hero e as funcionalidades. */
const MARQUEE: [string[], string[]] = [
  ['Pix direto na sua conta', 'Entrega por bairro', 'Cartão-presente'],
  ['A loja com a sua cara', 'Estoque por lote', 'Pedido pronto no WhatsApp'],
]

/** Os três momentos reais (prints) que o celular da cena percorre. */
const PHONE_SCREENS: Record<'create' | 'setup' | 'sell', PhoneStep['screen']> = {
  create: { src: '/images/platform/tela-cadastro.webp', alt: 'Tela de cadastro da Floruna no celular', width: 780, height: 3600 },
  setup: { src: '/images/platform/tela-vitrine.webp', alt: 'Vitrine de uma loja Floruna no celular, com o buquê em destaque', width: 780, height: 5100 },
  sell: { src: '/images/platform/tela-produto.webp', alt: 'Página de um buquê com preço e botão de compra no celular', width: 780, height: 4200 },
}
const PHONE_ACCENTS = { create: '#355944', setup: '#8a1534', sell: '#7b5aa6' } as const

/**
 * Os buquês do hero. Cada um empresta a cor à página inteira; juntos mostram,
 * antes de qualquer texto, que a loja Floruna se veste da cor de quem vende.
 */
const BOUQUETS: BloomBouquet[] = [
  { id: 'vinho', src: '/images/bouquets/rosas-vermelhas.webp', alt: 'Buquê de rosas vermelhas com laço de cetim', name: 'Vinho', accent: '#8a1534', pick: 'Mostrar o tema vinho' },
  { id: 'rosa', src: '/images/bouquets/peonias.webp', alt: 'Buquê de peônias rosa embrulhado em papel translúcido', name: 'Rosa', accent: '#f2c6d3', pick: 'Mostrar o tema rosa' },
  { id: 'lavanda', src: '/images/bouquets/lavanda.webp', alt: 'Buquê de lavanda e lilás com laço lavanda', name: 'Lavanda', accent: '#5d4391', pick: 'Mostrar o tema lavanda' },
  { id: 'laranja', src: '/images/bouquets/tulipas-laranja.webp', alt: 'Buquê de tulipas laranja e girassóis', name: 'Laranja', accent: '#d9651c', pick: 'Mostrar o tema laranja' },
  { id: 'verde', src: '/images/bouquets/rosas-brancas.webp', alt: 'Buquê de rosas brancas e hortênsia com laço verde-sálvia', name: 'Verde', accent: '#34584a', pick: 'Mostrar o tema verde' },
]

/**
 * Home do SaaS — servida na RAIZ do domínio da plataforma pelo rewrite do
 * `proxy.ts`. Antes desta página, o domínio raiz devolvia a vitrine da loja
 * padrão: o endereço da plataforma era a loja de um cliente.
 */
export default async function PlatformHomePage() {
  const tp = await getTranslations('platform.pages')
  const tsh = await getTranslations('platform.showcase')
  const tst = await getTranslations('platform.steps')
  const phoneSteps: PhoneStep[] = (['create', 'setup', 'sell'] as const).map((key) => ({
    id: key,
    title: tst(`${key}.title`),
    body: tst(`${key}.description`),
    screen: PHONE_SCREENS[key],
    accent: PHONE_ACCENTS[key],
  }))
  const showcaseLabels = {
    title: tsh('title'),
    heading: tsh.rich('heading', { em: (chunks) => chunks }),
    previous: tsh('previous'),
    next: tsh('next'),
    visit: tsh('visit'),
    empty: tsh('empty'),
  }
  // Preço vem da API para não divergir do que o checkout de assinatura cobra.
  const [plans, showcase, stats] = await Promise.all([
    tenantRepository.publicPlans().catch(() => null),
    showcaseRepository.listPublic().catch(() => []),
    tenantRepository.publicStats().catch(() => ({ liveStores: 0 })),
  ])
  const prices = plans?.prices ?? {
    free: 0,
    essential: 7900,
    pro: 14900,
    complete: 24900,
  }
  const freeMaxProducts = plans?.plans.free.maxProducts ?? 25

  return (
    <div className="flex flex-col">
      <BloomHero bouquets={BOUQUETS} groupLabel="Escolha uma cor" hint="A sua loja veste a cor do buquê, e você escolhe a sua.">
        <p className="text-micro font-bold uppercase tracking-caps opacity-80 max-md:hidden">
          {tp('home')}
        </p>
        <h1 className="mb-3 mt-1 font-heading text-[2.125rem] leading-[1.06] md:my-[1.375rem] text-inherit md:text-[clamp(2.625rem,5.1vw,4.625rem)]">
          Sua floricultura
          <br />
          online,{' '}
          <em className="not-italic text-[var(--flower-accent)] transition-colors duration-700">
            com a
            <br />
            sua cara
          </em>
        </h1>
        <p className="max-w-[27.5rem] text-[0.9375rem] leading-[1.55] opacity-90 md:text-lg md:leading-[1.6]">
          Pare de vender por catálogo no WhatsApp. Sua loja no ar hoje, com o
          Pix caindo direto na sua conta.
        </p>

        <div className="mb-3 mt-4 flex flex-wrap items-center gap-x-6 gap-y-3 md:mb-5 md:mt-[1.875rem]">
          <Link
            href={`${PLATFORM_BASE}/cadastro`}
            className="inline-flex min-h-12 w-full items-center justify-center gap-4 rounded-[var(--radius)] bg-[var(--flower-ink)] px-6 py-3 font-semibold leading-snug text-[var(--flower-bg)] transition-[filter,background-color,color] duration-700 hover:brightness-90 sm:w-auto"
          >
            Criar minha loja grátis
            <ArrowUpRight aria-hidden className="size-4" />
          </Link>
          <Link
            href={`${PLATFORM_BASE}/precos`}
            className="inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-[5px] md:text-base"
          >
            Ver planos
          </Link>
        </div>

        <p className="text-xs leading-[1.7] opacity-80 md:text-base md:leading-prose">
          Sem cartão de crédito · Loja no ar em 2 minutos
          <br />
          Cancele quando quiser
        </p>
      </BloomHero>

      {stats.liveStores > 0 && (
        <p className="mx-auto flex w-full max-w-7xl items-center gap-3 px-5 md:px-12">
          <span className="flex w-full items-center gap-3 border-t border-border py-[1.375rem] text-xs font-semibold md:text-[0.8125rem]">
            <span
              aria-hidden
              className="size-2 shrink-0 rounded-full bg-musgo"
            />
            {stats.liveStores.toLocaleString('pt-BR')}{' '}
            {stats.liveStores === 1 ? 'loja está' : 'lojas estão'} no ar agora
          </span>
        </p>
      )}

      <ScrollMarquee lines={MARQUEE} label="O que a Floruna entrega" />
      <PlatformFeatureStack />
      <ScrollPhone steps={phoneSteps} eyebrow={tst('eyebrow')} heading={tst('title')} />
      <StoreShowcase labels={showcaseLabels} items={showcase} />
      <PlatformPlans prices={prices} freeMaxProducts={freeMaxProducts} />
      <PlatformFaq />
      <PlatformCta />
    </div>
  )
}
