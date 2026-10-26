import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import { tenantRepository } from '@/lib/repositories'
import {
  PlatformCta,
  PlatformFaq,
  PlatformPlans,
} from '@/components/platform/platform-sections'

export const metadata: Metadata = {
  title: 'Preços',
  description:
    'Planos da plataforma para floriculturas: comece grátis e faça upgrade quando a loja crescer. Sem fidelidade.',
}

export const dynamic = 'force-dynamic'

export default async function PricingPage() {
  const tp = await getTranslations('platform.pages')
  const plans = await tenantRepository.publicPlans().catch(() => null)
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
        <div className="mx-auto flex max-w-3xl flex-col items-center gap-6 px-6 py-24 text-center md:px-12 md:py-28">
          <span className="text-[0.6875rem] font-bold uppercase tracking-[0.16em]">{tp('pricing')}</span>
          <h1 className="font-heading text-[clamp(2.25rem,5vw,3.5rem)] text-texto text-balance">
            Pague só quando a loja{' '}
            <em className="not-italic text-vinho">crescer</em>
          </h1>
          <p className="max-w-lg text-sm leading-[1.8] text-muted-foreground text-pretty">
            O plano Grátis não expira e não pede cartão. Escolha o Essencial
            para vender online, o Profissional para operar PDV e financeiro ou o
            Completo para fiscal e integrações.
          </p>
        </div>
      </section>

      <PlatformPlans prices={prices} freeMaxProducts={freeMaxProducts} />
      <PlatformFaq />
      <PlatformCta />
    </div>
  )
}
