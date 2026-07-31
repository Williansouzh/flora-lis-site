'use client'

import { Check, Gem, Sprout, Store, Crown } from 'lucide-react'
import { cn } from '@/lib/utils'
import { formatCurrency } from '@/lib/utils/format'
import { Button } from '@/components/ui/button'
import { PLAN_SELECT_EVENT } from '@/components/site/store-signup-form'
import type { TenantPlan } from '@/lib/repositories/tenant.repository.api'

interface PricingCardsProps {
  prices: Record<TenantPlan, number>
  freeMaxProducts: number
}

function choosePlan(plan: TenantPlan) {
  window.dispatchEvent(new CustomEvent(PLAN_SELECT_EVENT, { detail: plan }))
  document.getElementById('criar-loja')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

const PAID_FEATURES: Record<Exclude<TenantPlan, 'free'>, string[]> = {
  essential: [
    'Até 150 produtos e 300 pedidos/mês',
    'Domínio próprio e loja sem marca da plataforma',
    'Mercado Pago e Pix automático',
    'Campanhas, cupons, avaliações e entregas',
    '2 usuários e 1 GB de arquivos',
  ],
  pro: [
    'Tudo do Essencial',
    'PDV, caixa e recibo térmico',
    'Financeiro, compras e fornecedores',
    'CRM, LTV e relatórios avançados',
    'Assinaturas e propostas de eventos',
    '5 usuários e 5 GB de arquivos',
  ],
  complete: [
    'Tudo do Profissional',
    'Emissão fiscal NF-e e NFC-e',
    'API, webhooks e feeds de catálogo',
    'Exportação contábil e auditoria avançada',
    'Até 5.000 pedidos/mês',
    '15 usuários e 20 GB de arquivos',
  ],
}

function PlanCard({
  plan, name, icon, price, features, highlighted = false,
}: {
  plan: TenantPlan
  name: string
  icon: React.ReactNode
  price: number
  features: string[]
  highlighted?: boolean
}) {
  return (
    <article className={cn('relative flex flex-col border bg-card p-6', highlighted ? 'border-dourado shadow-lg lg:-translate-y-2' : 'border-border')}>
      {highlighted && <span className="absolute -top-3 left-5 bg-dourado px-3 py-1 text-[0.5625rem] font-semibold uppercase tracking-[0.18em] text-white">Mais escolhido</span>}
      <div className="flex items-center gap-2">{icon}<h3 className="font-heading text-2xl text-foreground">{name}</h3></div>
      <p className="mt-4"><span className="font-heading text-4xl text-vinho">{formatCurrency(price)}</span><span className="text-sm text-texto-suave">/mês</span></p>
      <ul className="mt-6 flex-1 space-y-3">
        {features.map((feature) => <li key={feature} className="flex items-start gap-2 text-sm text-texto"><Check className="mt-0.5 size-4 shrink-0 text-green-600" />{feature}</li>)}
      </ul>
      <Button onClick={() => choosePlan(plan)} variant={highlighted ? 'default' : 'outline'} size="lg" className="mt-8 w-full">
        {plan === 'free' ? 'Começar grátis' : `Escolher ${name}`}
      </Button>
    </article>
  )
}

export function PricingCards({ prices, freeMaxProducts }: PricingCardsProps) {
  return (
    <div className="mx-auto grid max-w-7xl gap-5 md:grid-cols-2 xl:grid-cols-4">
      <PlanCard plan="free" name="Grátis" icon={<Sprout className="size-6 text-green-600" />} price={0} features={[`Até ${freeMaxProducts} produtos`, '30 pedidos por mês', '1 usuário e 250 MB', 'Loja no subdomínio', 'Pedidos, Pix manual e estoque básico']} />
      <PlanCard plan="essential" name="Essencial" icon={<Store className="size-6 text-vinho" />} price={prices.essential} features={PAID_FEATURES.essential} />
      <PlanCard plan="pro" name="Profissional" icon={<Gem className="size-6 text-dourado" />} price={prices.pro} features={PAID_FEATURES.pro} highlighted />
      <PlanCard plan="complete" name="Completo" icon={<Crown className="size-6 text-vinho" />} price={prices.complete} features={PAID_FEATURES.complete} />
    </div>
  )
}
