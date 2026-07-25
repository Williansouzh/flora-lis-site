'use client'

import { useState } from 'react'
import { AlertTriangle, Check, Gem, LoaderCircle, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { formatCurrency } from '@/lib/utils/format'
import type {
  BillingEvent,
  BillingEventType,
  BillingStatus,
} from '@/lib/repositories/tenant.repository.api'
import { adminFetch } from '@/lib/api/admin-fetch'

const EVENT_META: Record<BillingEventType, { label: string; tone: string }> = {
  subscription_activated: { label: 'Assinatura ativada', tone: 'text-green-700' },
  payment_recovered: { label: 'Pagamento regularizado', tone: 'text-green-700' },
  payment_failed: { label: 'Cobrança falhou', tone: 'text-amber-700' },
  subscription_canceled: { label: 'Assinatura cancelada', tone: 'text-texto-suave' },
  downgraded: { label: 'Rebaixada para o Grátis', tone: 'text-destructive' },
}

interface FeatureRow {
  label: string
  free: string | boolean
  pro: string | boolean
}

const FEATURES: FeatureRow[] = [
  { label: 'Produtos no catálogo', free: 'Até 25', pro: 'Ilimitados' },
  { label: 'Fotos por produto', free: '3', pro: '8' },
  { label: 'Pedidos e checkout Pix', free: true, pro: true },
  { label: 'Cupons e avaliações', free: true, pro: true },
  { label: 'Pagamento automático (Mercado Pago)', free: false, pro: true },
  { label: 'Domínio próprio', free: false, pro: true },
]

function FeatureValue({ value }: { value: string | boolean }) {
  if (value === true) return <Check className="mx-auto size-4 text-green-600" />
  if (value === false) return <X className="mx-auto size-4 text-texto-suave/50" />
  return <span>{value}</span>
}

/**
 * Estado da cobrança em destaque: teste gratuito correndo ou pagamento
 * falhando. O aviso de inadimplência é o mais importante da página — é a
 * janela em que o lojista ainda pode agir antes de perder recursos.
 */
function BillingBanner({ status }: { status: BillingStatus }) {
  if (status.pastDueSince) {
    const dias = status.graceDaysLeft ?? 0
    return (
      <div className="rounded-xl border border-destructive/40 bg-destructive/5 p-4">
        <p className="flex items-center gap-2 font-medium text-destructive">
          <AlertTriangle className="size-4" />
          Não conseguimos renovar sua assinatura
        </p>
        <p className="mt-2 text-sm text-texto-suave">
          Sua loja continua funcionando normalmente
          {dias > 0 ? ` por mais ${dias} dia(s)` : ' até hoje'}. Atualize a forma
          de pagamento para não perder o recebimento automático, o domínio
          próprio e o catálogo ilimitado.
        </p>
      </div>
    )
  }

  if (status.inTrial) {
    const dias = status.trialDaysLeft ?? 0
    return (
      <div className="rounded-xl border border-dourado/40 bg-dourado/5 p-4">
        <p className="flex items-center gap-2 font-medium text-bordo">
          <Gem className="size-4" />
          Você está testando o plano Profissional
        </p>
        <p className="mt-2 text-sm text-texto-suave">
          Faltam <strong>{dias} dia(s)</strong> de teste gratuito. Depois disso a
          loja volta ao plano Grátis automaticamente — sem cobrança e sem perder
          nenhum dado.
        </p>
      </div>
    )
  }

  return null
}

/** Página "Plano": assinatura, upgrade e cancelamento self-service. */
export function PlanManager({
  status,
  history = [],
}: {
  status: BillingStatus
  history?: BillingEvent[]
}) {
  const [loading, setLoading] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Plano EFETIVO: quem está em teste gratuito ou no período de graça vê a
  // loja como Profissional, porque os recursos realmente estão liberados.
  const isPro = status.effectivePlan === 'pro'
  // Assinatura paga de fato — é o que decide mostrar "cancelar" ou "assinar".
  const hasPaidPlan = status.plan === 'pro'

  async function handleUpgrade() {
    setLoading(true)
    setError(null)
    try {
      const res = await adminFetch('/api/admin/billing', { method: 'POST' })
      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error ?? 'Não foi possível iniciar a assinatura.')
      }
      window.location.href = data.checkoutUrl
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro inesperado.')
      setLoading(false)
    }
  }

  async function handleCancel() {
    if (
      !window.confirm(
        'Cancelar a assinatura? Sua loja volta ao plano Grátis imediatamente ' +
          '(gateway de pagamento e domínio próprio deixam de funcionar).',
      )
    ) {
      return
    }
    setCancelling(true)
    setError(null)
    try {
      const res = await adminFetch('/api/admin/billing/cancel', { method: 'POST' })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(data.error ?? 'Não foi possível cancelar agora.')
      }
      window.location.reload()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro inesperado.')
      setCancelling(false)
    }
  }

  return (
    <div className="space-y-8">
      <header className="flex items-center gap-3">
        <Gem className="size-6 text-bordo" />
        <div>
          <h1 className="font-heading text-3xl text-bordo">Plano</h1>
          <p className="text-texto-suave">
            Sua loja está no plano{' '}
            <Badge variant={isPro ? 'dourado' : 'neutral'}>{status.planLabel}</Badge>
          </p>
        </div>
      </header>

      <BillingBanner status={status} />

      <section className="overflow-x-auto rounded-xl border border-border bg-background">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-texto-suave">
              <th className="px-4 py-3 text-left font-medium">Recurso</th>
              <th className="px-4 py-3 text-center font-medium">
                Grátis
              </th>
              <th className="px-4 py-3 text-center font-medium text-bordo">
                Profissional — {formatCurrency(status.proPlanPrice)}/mês
              </th>
            </tr>
          </thead>
          <tbody>
            {FEATURES.map((row) => (
              <tr key={row.label} className="border-b border-border/60 last:border-0">
                <td className="px-4 py-3 text-foreground">{row.label}</td>
                <td className="px-4 py-3 text-center text-texto-suave">
                  <FeatureValue value={row.free} />
                </td>
                <td className="px-4 py-3 text-center text-foreground">
                  <FeatureValue value={row.pro} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {hasPaidPlan ? (
        <div className="space-y-3">
          <p className="text-sm text-texto-suave">
            Plano Profissional ativo
            {status.planActivatedAt
              ? ` desde ${new Date(status.planActivatedAt).toLocaleDateString('pt-BR')}`
              : ''}
            . Obrigado por crescer com a gente! 🌸
          </p>
          {status.hasActiveSubscription ? (
            <div className="flex items-center gap-4">
              <Button variant="outline" onClick={handleCancel} disabled={cancelling}>
                {cancelling && <LoaderCircle className="size-4 animate-spin" />}
                Cancelar assinatura
              </Button>
              {error && <p className="text-sm text-destructive">{error}</p>}
            </div>
          ) : (
            <p className="text-xs text-texto-suave">
              Seu plano é gerenciado pela plataforma — fale com o suporte para alterá-lo.
            </p>
          )}
        </div>
      ) : (
        <div className="flex items-center gap-4">
          <Button onClick={handleUpgrade} disabled={loading || !status.billingEnabled}>
            {loading && <LoaderCircle className="size-4 animate-spin" />}
            Assinar o Profissional — {formatCurrency(status.proPlanPrice)}/mês
          </Button>
          {!status.billingEnabled && (
            <p className="text-sm text-texto-suave">
              Assinaturas em breve — fale com o suporte para upgrade manual.
            </p>
          )}
          {error && <p className="text-sm text-destructive">{error}</p>}
        </div>
      )}

      {history.length > 0 && (
        <section className="rounded-xl border border-border bg-background p-6">
          <h2 className="font-heading text-lg text-foreground">
            Histórico de cobrança
          </h2>
          <ul className="mt-4 divide-y divide-border">
            {history.map((ev) => {
              const meta = EVENT_META[ev.type]
              return (
                <li
                  key={ev.id}
                  className="flex items-center justify-between gap-4 py-3 text-sm"
                >
                  <span className="flex items-center gap-3">
                    <span className={`font-medium ${meta.tone}`}>{meta.label}</span>
                    <span className="text-texto-suave">
                      {new Date(ev.createdAt).toLocaleDateString('pt-BR', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </span>
                  </span>
                  {ev.amountCents != null && (
                    <span className="font-medium text-foreground">
                      {formatCurrency(ev.amountCents)}
                    </span>
                  )}
                </li>
              )
            })}
          </ul>
        </section>
      )}
    </div>
  )
}
