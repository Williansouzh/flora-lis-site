import type { Metadata } from 'next'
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
  const plans = await tenantRepository.publicPlans().catch(() => null)
  const proPlanPrice = plans?.proPlanPrice ?? 9900
  const freeMaxProducts = plans?.plans.free.maxProducts ?? 25

  return (
    <div className="flex flex-col">
      <section className="border-b border-border bg-secondary">
        <div className="mx-auto flex max-w-3xl flex-col items-center gap-6 px-6 py-24 text-center md:px-12 md:py-28">
          <span className="eyebrow text-vinho">Planos</span>
          <h1 className="font-heading text-[clamp(2.25rem,5vw,3.5rem)] font-light text-texto text-balance">
            Pague só quando a loja <em className="italic text-vinho">crescer</em>
          </h1>
          <p className="max-w-lg text-sm leading-[1.8] text-muted-foreground text-pretty">
            O plano Grátis não expira e não pede cartão. O Profissional entra
            quando o catálogo passar do limite ou você quiser receber pagamento
            automático e usar domínio próprio.
          </p>
        </div>
      </section>

      <PlatformPlans
        proPlanPrice={proPlanPrice}
        freeMaxProducts={freeMaxProducts}
      />
      <PlatformFaq />
      <PlatformCta />
    </div>
  )
}
