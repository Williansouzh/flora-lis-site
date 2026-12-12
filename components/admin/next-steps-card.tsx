'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import Link from 'next/link'
import { ArrowRight, CreditCard, Package, Sparkles, Truck, X } from 'lucide-react'

const STEPS = [
  {
    href: '/admin/produtos',
    icon: Package,
    title: 'Cadastre seus produtos',
    description: 'Fotos, preços e variações de tamanho.',
  },
  {
    href: '/admin/configuracoes',
    icon: CreditCard,
    title: 'Configure o recebimento',
    description: 'Chave Pix ou gateway de pagamento.',
  },
  {
    href: '/admin/entregas',
    icon: Truck,
    title: 'Defina as áreas de entrega',
    description: 'Frete por faixa de CEP (opcional).',
  },
]

/**
 * "Próximos passos" no dashboard, exibido depois do onboarding enquanto a loja
 * ainda não tem produtos. A personalização visual já foi feita no wizard de
 * primeiro acesso — aqui ficam só as tarefas que restam para vender.
 */
export function NextStepsCard() {
  const ts = useTranslations('admin.shell')
  const [hidden, setHidden] = useState(false)
  if (hidden) return null

  return (
    <section className="relative rounded-xl border border-dourado/40 bg-dourado/5 p-6">
      <button
        type="button"
        onClick={() => setHidden(true)}
        aria-label={ts('nextSteps.hide')}
        className="absolute right-2 top-2 grid size-10 place-items-center rounded-md text-texto-suave hover:bg-muted hover:text-foreground"
      >
        <X className="size-4" />
      </button>
      <div className="flex items-center gap-2">
        <Sparkles className="size-5 text-dourado" />
        <h2 className="font-heading text-xl text-bordo">
          {ts('nextSteps.hint')}
        </h2>
      </div>
      <ul className="mt-4 grid gap-3 md:grid-cols-3">
        {STEPS.map(({ href, icon: Icon, title, description }) => (
          <li key={href}>
            <Link
              href={href}
              className="group flex items-center gap-3 rounded-lg border border-border bg-background p-4 transition-colors hover:border-dourado"
            >
              <Icon className="size-5 shrink-0 text-dourado" />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-foreground">{title}</span>
                <span className="block text-xs text-texto-suave">{description}</span>
              </span>
              <ArrowRight className="size-4 shrink-0 text-texto-suave transition-transform group-hover:translate-x-0.5" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
