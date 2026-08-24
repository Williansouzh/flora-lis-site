'use client'

import { Check, Gem, Sprout, Store, Crown } from 'lucide-react'
import type { PlanCardLabels } from '@/lib/i18n/plan-labels'
import { cn } from '@/lib/utils'
import { formatCurrency } from '@/lib/utils/format'
import { Button } from '@/components/ui/button'
import { PLAN_SELECT_EVENT } from '@/components/site/store-signup-form'
import type { TenantPlan } from '@/lib/repositories/tenant.repository.api'

interface PricingCardsProps {
  prices: Record<TenantPlan, number>
  /**
   * Nome e itens de cada plano, resolvidos no SERVIDOR.
   *
   * Este componente é client (dispara o evento de escolha de plano), e um
   * `useTranslations` aqui traz o runtime ICU para a página de preços — que é
   * pública e medida por Core Web Vitals como qualquer outra (ADR-0010).
   */
  labels: PlanCardLabels
}

function choosePlan(plan: TenantPlan) {
  window.dispatchEvent(new CustomEvent(PLAN_SELECT_EVENT, { detail: plan }))
  document
    .getElementById('criar-loja')
    ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

/*
 * Só as CHAVES. O texto vive no catálogo (`plans.features`) — é ele que o
 * painel do superadmin traduz, e uma lista cravada aqui ficaria de fora.
 */

function PlanCard({
  plan,
  name,
  icon,
  price,
  features,
  highlighted = false,
}: {
  plan: TenantPlan
  name: string
  icon: React.ReactNode
  price: number
  features: string[]
  highlighted?: boolean
}) {
  return (
    <article
      className={cn(
        'relative flex flex-col border bg-card p-6',
        highlighted
          ? 'border-dourado shadow-lg lg:-translate-y-2'
          : 'border-border',
      )}
    >
      {highlighted && (
        <span className="absolute -top-3 left-5 bg-dourado px-3 py-1 text-[0.5625rem] font-semibold uppercase tracking-[0.18em] text-white">
          Mais escolhido
        </span>
      )}
      <div className="flex items-center gap-2">
        {icon}
        <h3 className="font-heading text-2xl text-foreground">{name}</h3>
      </div>
      <p className="mt-4">
        <span className="font-heading text-4xl text-vinho">
          {formatCurrency(price)}
        </span>
        <span className="text-sm text-texto-suave">/mês</span>
      </p>
      <ul className="mt-6 flex-1 space-y-3">
        {features.map((feature) => (
          <li
            key={feature}
            className="flex items-start gap-2 text-sm text-texto"
          >
            <Check className="mt-0.5 size-4 shrink-0 text-green-600" />
            {feature}
          </li>
        ))}
      </ul>
      <Button
        onClick={() => choosePlan(plan)}
        variant={highlighted ? 'default' : 'outline'}
        size="lg"
        className="mt-8 w-full"
      >
        {plan === 'free' ? 'Começar grátis' : `Escolher ${name}`}
      </Button>
    </article>
  )
}

export function PricingCards({ prices, labels }: PricingCardsProps) {
  return (
    <div className="mx-auto grid max-w-7xl gap-5 md:grid-cols-2 xl:grid-cols-4">
      <PlanCard
        plan="free"
        name={labels.names.free}
        icon={<Sprout className="size-6 text-green-600" />}
        price={0}
        features={labels.features.free}
      />
      <PlanCard
        plan="essential"
        name={labels.names.essential}
        icon={<Store className="size-6 text-vinho" />}
        price={prices.essential}
        features={labels.features.essential}
      />
      <PlanCard
        plan="pro"
        name={labels.names.pro}
        icon={<Gem className="size-6 text-dourado" />}
        price={prices.pro}
        features={labels.features.pro}
        highlighted
      />
      <PlanCard
        plan="complete"
        name={labels.names.complete}
        icon={<Crown className="size-6 text-vinho" />}
        price={prices.complete}
        features={labels.features.complete}
      />
    </div>
  )
}
