'use client'

import { useState } from 'react'
import Link from 'next/link'
import {
  ArrowRight,
  LoaderCircle,
  Package,
  Palette,
  Settings,
  Sparkles,
  Truck,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { adminFetch } from '@/lib/api/admin-fetch'

const STEPS = [
  {
    href: '/admin/aparencia',
    icon: Palette,
    title: 'Deixe a loja com a sua cara',
    description: 'Cores, logo e banner principal.',
  },
  {
    href: '/admin/configuracoes',
    icon: Settings,
    title: 'Configure WhatsApp e pagamento',
    description: 'Número da loja, taxas e forma de receber.',
  },
  {
    href: '/admin/produtos',
    icon: Package,
    title: 'Cadastre seus produtos',
    description: 'Fotos, preços e variações de tamanho.',
  },
  {
    href: '/admin/entregas',
    icon: Truck,
    title: 'Defina as áreas de entrega',
    description: 'Frete por faixa de CEP (opcional).',
  },
]

/**
 * Guia de primeiros passos exibido no dashboard enquanto a loja não concluiu
 * o onboarding. "Concluir" marca o tenant e o guia some.
 */
export function OnboardingChecklist() {
  const [dismissing, setDismissing] = useState(false)
  const [dismissed, setDismissed] = useState(false)

  async function handleDismiss() {
    setDismissing(true)
    try {
      const res = await adminFetch('/api/admin/tenant', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ onboardingCompleted: true }),
      })
      if (res.ok) setDismissed(true)
    } finally {
      setDismissing(false)
    }
  }

  if (dismissed) return null

  return (
    <section className="rounded-xl border border-dourado/40 bg-dourado/5 p-6">
      <div className="flex items-center gap-2">
        <Sparkles className="size-5 text-dourado" />
        <h2 className="font-heading text-xl text-bordo">
          Bem-vinda! Vamos deixar sua loja pronta
        </h2>
      </div>
      <ul className="mt-4 grid gap-3 md:grid-cols-2">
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
      <div className="mt-4 flex justify-end">
        <Button variant="ghost" size="sm" onClick={handleDismiss} disabled={dismissing}>
          {dismissing && <LoaderCircle className="size-4 animate-spin" />}
          Já configurei tudo — ocultar guia
        </Button>
      </div>
    </section>
  )
}
