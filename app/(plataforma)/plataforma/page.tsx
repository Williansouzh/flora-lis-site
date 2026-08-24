import Link from 'next/link'
import { getTranslations } from 'next-intl/server'
import { ArrowRight, Check } from 'lucide-react'
import { showcaseRepository, tenantRepository } from '@/lib/repositories'
import {
  PlatformCta,
  PlatformFaq,
  PlatformFeatures,
  PlatformPlans,
  PlatformSteps,
} from '@/components/platform/platform-sections'
import { DashboardPreview } from '@/components/platform/dashboard-preview'
import { StoreShowcase } from '@/components/platform/store-showcase'
import { PLATFORM_BASE } from '@/lib/platform-host'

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
    heading: tsh.rich('heading', {
      em: (chunks) => <em className="italic text-vinho">{chunks}</em>,
    }),
    previous: tsh('previous'),
    next: tsh('next'),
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
      <section className="border-b border-border bg-secondary">
        <div className="mx-auto grid max-w-7xl items-center gap-16 px-6 py-24 md:px-12 md:py-28 lg:grid-cols-[1.1fr_1fr]">
          <div className="flex flex-col gap-7">
            <span className="eyebrow text-vinho">{tp('home')}</span>
            <h1 className="font-heading text-[clamp(2.5rem,5.5vw,4rem)] font-light text-texto text-balance">
              Sua floricultura online,{' '}
              <em className="italic text-vinho">com a sua cara</em>
            </h1>
            <p className="max-w-lg text-sm leading-[1.8] text-texto/70 text-pretty">
              Pare de vender por catálogo no WhatsApp. Sua loja no ar hoje, com
              o Pix caindo direto na sua conta.
            </p>

            <div className="flex flex-wrap gap-4">
              <Link
                href={`${PLATFORM_BASE}/cadastro`}
                style={
                  { '--fill': 'var(--vinho-escuro)' } as React.CSSProperties
                }
                className="btn-fill group inline-flex items-center gap-3 bg-vinho px-10 py-4 text-[0.6875rem] uppercase tracking-[0.15em] text-primary-foreground transition-colors duration-500 ease-editorial"
              >
                Criar minha loja grátis
                <ArrowRight
                  className="size-3.5 transition-transform duration-300 ease-editorial group-hover:translate-x-1"
                  strokeWidth={1.5}
                />
              </Link>
              <Link
                href={`${PLATFORM_BASE}/precos`}
                className="inline-flex items-center px-10 py-4 text-[0.6875rem] uppercase tracking-[0.15em] text-texto ring-1 ring-inset ring-border transition-colors duration-500 ease-editorial hover:text-vinho hover:ring-vinho"
              >
                Ver planos
              </Link>
            </div>

            <ul className="flex flex-wrap gap-x-6 gap-y-2 text-xs text-texto-suave">
              {[
                'Sem cartão de crédito',
                'Loja no ar em 2 minutos',
                'Cancele quando quiser',
              ].map((item) => (
                <li key={item} className="flex items-center gap-2">
                  <Check className="size-3 text-musgo" strokeWidth={2} />
                  {item}
                </li>
              ))}
            </ul>
            {stats.liveStores > 0 && (
              <p className="text-sm font-semibold text-musgo">
                {stats.liveStores.toLocaleString('pt-BR')}{' '}
                {stats.liveStores === 1 ? 'loja está' : 'lojas estão'} no ar
                agora
              </p>
            )}
          </div>

          {/* O produto precisa ser VISTO. Desenhado em CSS a partir do painel
              real — captura de tela viraria imagem desatualizada. */}
          <DashboardPreview />
        </div>
      </section>

      <PlatformFeatures />
      <StoreShowcase labels={showcaseLabels} items={showcase} />
      <PlatformSteps />
      <PlatformPlans prices={prices} freeMaxProducts={freeMaxProducts} />
      <PlatformFaq />
      <PlatformCta />
    </div>
  )
}
