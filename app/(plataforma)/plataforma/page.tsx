import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { tenantRepository } from '@/lib/repositories'
import {
  PlatformCta,
  PlatformFeatures,
  PlatformPlans,
} from '@/components/platform/platform-sections'

export const dynamic = 'force-dynamic'

/**
 * Home do SaaS — servida na RAIZ do domínio da plataforma pelo rewrite do
 * `proxy.ts`. Antes desta página, o domínio raiz devolvia a vitrine da loja
 * padrão: o endereço da plataforma era a loja de um cliente.
 */
export default async function PlatformHomePage() {
  // Preço vem da API para não divergir do que o checkout de assinatura cobra.
  const plans = await tenantRepository.publicPlans().catch(() => null)
  const proPlanPrice = plans?.proPlanPrice ?? 9900
  const freeMaxProducts = plans?.plans.free.maxProducts ?? 25

  return (
    <div className="flex flex-col">
      <section className="border-b border-border bg-secondary">
        <div className="mx-auto flex max-w-4xl flex-col items-center gap-8 px-6 py-28 text-center md:px-12 md:py-36">
          <span className="eyebrow text-vinho">Para floriculturas</span>
          <h1 className="font-heading text-[clamp(2.5rem,6vw,4.5rem)] font-light text-texto text-balance">
            Sua floricultura online,{' '}
            <em className="italic text-vinho">com a sua cara</em>
          </h1>
          <p className="max-w-xl text-sm leading-[1.8] text-muted-foreground text-pretty">
            Catálogo com fotos, pedidos com Pix na sua conta, zonas de entrega e
            controle de estoque com validade — num painel feito para quem vende
            flores, não para quem vende software.
          </p>

          <div className="flex flex-wrap justify-center gap-4">
            <Link
              href="/cadastro"
              style={{ '--fill': 'var(--vinho-escuro)' } as React.CSSProperties}
              className="btn-fill group inline-flex items-center gap-3 bg-vinho px-10 py-4 text-[0.6875rem] uppercase tracking-[0.15em] text-primary-foreground transition-colors duration-500 ease-editorial"
            >
              Criar minha loja grátis
              <ArrowRight
                className="size-3.5 transition-transform duration-300 ease-editorial group-hover:translate-x-1"
                strokeWidth={1.5}
              />
            </Link>
            <Link
              href="/precos"
              className="inline-flex items-center px-10 py-4 text-[0.6875rem] uppercase tracking-[0.15em] text-texto ring-1 ring-inset ring-border transition-colors duration-500 ease-editorial hover:text-vinho hover:ring-vinho"
            >
              Ver planos
            </Link>
          </div>

          <p className="text-xs text-pedra">
            Sem cartão de crédito · loja no ar hoje · cancele quando quiser
          </p>
        </div>
      </section>

      <PlatformFeatures />
      <PlatformPlans
        proPlanPrice={proPlanPrice}
        freeMaxProducts={freeMaxProducts}
      />
      <PlatformCta />
    </div>
  )
}
