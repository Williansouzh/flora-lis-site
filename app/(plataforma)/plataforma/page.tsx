import Image from 'next/image'
import Link from 'next/link'
import { getTranslations } from 'next-intl/server'
import { ArrowUpRight } from 'lucide-react'
import { showcaseRepository, tenantRepository } from '@/lib/repositories'
import {
  PlatformCta,
  PlatformFaq,
  PlatformFeatures,
  PlatformPlans,
  PlatformSteps,
  platformButton,
} from '@/components/platform/platform-sections'
import { StoreShowcase } from '@/components/platform/store-showcase'
import { PLATFORM_BASE } from '@/lib/platform-host'
import heroImage from '@/public/images/hero.png'

export const dynamic = 'force-dynamic'

/**
 * Home do SaaS — servida na RAIZ do domínio da plataforma pelo rewrite do
 * `proxy.ts`. Antes desta página, o domínio raiz devolvia a vitrine da loja
 * padrão: o endereço da plataforma era a loja de um cliente.
 */
export default async function PlatformHomePage() {
  const tp = await getTranslations('platform.pages')
  const tsh = await getTranslations('platform.showcase')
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
      <section className="mx-auto grid w-full max-w-7xl items-center gap-7 px-5 pb-10 pt-10 md:grid-cols-[1.05fr_1fr] md:gap-[4.4rem] md:px-12 md:pb-[2.6rem] md:pt-[4.4rem]">
        <div>
          <p className="text-[0.6875rem] font-bold uppercase tracking-[0.16em]">
            {tp('home')}
          </p>
          <h1 className="my-[1.125rem] font-heading text-[2.75rem] md:my-[1.375rem] md:text-[clamp(2.625rem,5.1vw,4.625rem)]">
            Sua floricultura
            <br />
            online,{' '}
            <em className="not-italic text-vinho">
              com a
              <br />
              sua cara
            </em>
          </h1>
          <p className="max-w-[27.5rem] md:text-lg">
            Pare de vender por catálogo no WhatsApp. Sua loja no ar hoje, com
            o Pix caindo direto na sua conta.
          </p>

          <div className="mb-[1.125rem] mt-6 flex flex-wrap items-center gap-[1.125rem] md:mb-5 md:mt-[1.875rem] md:gap-6">
            <Link href={`${PLATFORM_BASE}/cadastro`} className={platformButton}>
              Criar minha loja grátis
              <ArrowUpRight aria-hidden className="size-4" />
            </Link>
            <Link
              href={`${PLATFORM_BASE}/precos`}
              className="text-sm font-semibold underline underline-offset-[5px] hover:text-vinho md:text-base"
            >
              Ver planos
            </Link>
          </div>

          <p className="leading-[1.9] text-muted-foreground md:text-lg">
            Sem cartão de crédito · Loja no ar em 2 minutos
            <br />
            Cancele quando quiser
          </p>
        </div>

        {/* Moldura rosa deslocada atrás da foto: decorativa, por isso é um
            pseudo-elemento e nunca fundo de texto. */}
        <figure className="relative z-0 pb-4 pl-3.5 before:absolute before:inset-y-0 before:left-0 before:right-3.5 before:top-3.5 before:-z-10 before:bg-rosa md:pb-[2.125rem] md:pl-[1.375rem] md:before:bottom-3 md:before:right-[1.375rem] md:before:top-[1.375rem]">
          <Image
            src={heroImage}
            alt="Arranjos de rosas em tons de rosa e vinho em vasos de cerâmica sobre a bancada"
            priority
            sizes="(min-width: 768px) 45vw, 100vw"
            className="aspect-[1.25] w-full object-cover md:aspect-[1.02]"
          />
          <figcaption className="flex justify-between gap-3 pt-3.5 text-[0.625rem] md:text-xs">
            <span className="block font-heading text-lg text-vinho md:text-[1.375rem]">
              Você cuida das flores.
            </span>
            <span>A loja fica por nossa conta.</span>
          </figcaption>
        </figure>
      </section>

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

      <PlatformFeatures />
      <StoreShowcase labels={showcaseLabels} items={showcase} />
      <PlatformSteps />
      <PlatformPlans prices={prices} freeMaxProducts={freeMaxProducts} />
      <PlatformFaq />
      <PlatformCta />
    </div>
  )
}
