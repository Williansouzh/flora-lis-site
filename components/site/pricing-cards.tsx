'use client'

import { Check, Gem, Sprout } from 'lucide-react'
import { cn } from '@/lib/utils'
import { formatCurrency } from '@/lib/utils/format'
import { Button } from '@/components/ui/button'
import { PLAN_SELECT_EVENT } from '@/components/site/store-signup-form'

interface PricingCardsProps {
  proPlanPrice: number
  freeMaxProducts: number
}

/** Seleciona o plano no formulário de cadastro e rola até ele. */
function choosePlan(plan: 'free' | 'pro') {
  window.dispatchEvent(new CustomEvent(PLAN_SELECT_EVENT, { detail: plan }))
  document
    .getElementById('criar-loja')
    ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

interface PlanCardProps {
  icon: React.ReactNode
  name: string
  price: string
  priceHint: string
  features: string[]
  cta: string
  highlighted?: boolean
  onChoose: () => void
}

function PlanCard({
  icon,
  name,
  price,
  priceHint,
  features,
  cta,
  highlighted = false,
  onChoose,
}: PlanCardProps) {
  return (
    <div
      className={cn(
        'flex flex-col rounded-2xl border bg-card p-8',
        highlighted ? 'border-dourado shadow-lg' : 'border-border',
      )}
    >
      {highlighted && (
        <span className="mb-4 self-start rounded-full bg-dourado/15 px-3 py-1 text-xs font-medium uppercase tracking-wider text-dourado">
          Mais escolhido
        </span>
      )}
      <div className="flex items-center gap-2">
        {icon}
        <h3 className="font-heading text-2xl text-foreground">{name}</h3>
      </div>
      <p className="mt-4">
        <span className="font-heading text-4xl text-vinho">{price}</span>
        <span className="text-sm text-texto-suave"> {priceHint}</span>
      </p>
      <ul className="mt-6 flex-1 space-y-3">
        {features.map((feature) => (
          <li key={feature} className="flex items-start gap-2 text-sm text-texto">
            <Check className="mt-0.5 size-4 shrink-0 text-green-600" />
            {feature}
          </li>
        ))}
      </ul>
      <Button
        onClick={onChoose}
        variant={highlighted ? 'default' : 'outline'}
        size="lg"
        className="mt-8 w-full"
      >
        {cta}
      </Button>
    </div>
  )
}

export function PricingCards({ proPlanPrice, freeMaxProducts }: PricingCardsProps) {
  return (
    <div className="mx-auto grid max-w-3xl gap-6 md:grid-cols-2">
      <PlanCard
        icon={<Sprout className="size-6 text-green-600" />}
        name="Grátis"
        price="R$ 0"
        priceHint="/mês, para sempre"
        features={[
          `Até ${freeMaxProducts} produtos no catálogo`,
          'Loja com sua marca, cores e logo',
          'Pedidos com Pix (código copia e cola)',
          'Cartão de mensagem nos pedidos',
          'Cupons de desconto e avaliações',
          'Painel completo: estoque, pedidos e relatórios',
        ]}
        cta="Começar grátis"
        onChoose={() => choosePlan('free')}
      />
      <PlanCard
        icon={<Gem className="size-6 text-dourado" />}
        name="Profissional"
        price={formatCurrency(proPlanPrice)}
        priceHint="/mês"
        highlighted
        features={[
          'Produtos ilimitados',
          'Tudo do plano Grátis',
          'Pagamento automático via Mercado Pago (Pix confirmado na hora)',
          'Domínio próprio (www.sualoja.com.br)',
          'Até 8 fotos por produto',
          'Suporte prioritário',
        ]}
        cta="Escolher o Profissional"
        onChoose={() => choosePlan('pro')}
      />
    </div>
  )
}
