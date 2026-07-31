'use client'

import { useState } from 'react'
import { AlertTriangle, Check, Gem, LoaderCircle, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { formatCurrency } from '@/lib/utils/format'
import type { BillingEvent, BillingEventType, BillingStatus, TenantPlan } from '@/lib/repositories/tenant.repository.api'
import { adminFetch } from '@/lib/api/admin-fetch'

const EVENT_META: Record<BillingEventType, { label: string; tone: string }> = {
  subscription_activated: { label: 'Plano ativado ou alterado', tone: 'text-green-700' },
  payment_recovered: { label: 'Pagamento regularizado', tone: 'text-green-700' },
  payment_failed: { label: 'Cobrança falhou', tone: 'text-amber-700' },
  subscription_canceled: { label: 'Assinatura cancelada', tone: 'text-texto-suave' },
  downgraded: { label: 'Rebaixada para o Grátis', tone: 'text-destructive' },
}

type Value = string | boolean
type PaidPlan = Exclude<TenantPlan, 'free'>
const PAID: PaidPlan[] = ['essential', 'pro', 'complete']
const LABELS: Record<TenantPlan, string> = { free: 'Grátis', essential: 'Essencial', pro: 'Profissional', complete: 'Completo' }
const FEATURES: Array<{ label: string } & Record<TenantPlan, Value>> = [
  { label: 'Produtos', free: '25', essential: '150', pro: '1.000', complete: '5.000' },
  { label: 'Pedidos por mês', free: '30', essential: '300', pro: '1.500', complete: '5.000' },
  { label: 'Usuários', free: '1', essential: '2', pro: '5', complete: '15' },
  { label: 'Domínio e pagamento automático', free: false, essential: true, pro: true, complete: true },
  { label: 'PDV, caixa e financeiro', free: false, essential: false, pro: true, complete: true },
  { label: 'CRM, assinaturas e propostas', free: false, essential: false, pro: true, complete: true },
  { label: 'Fiscal, API e webhooks', free: false, essential: false, pro: false, complete: true },
]

function FeatureValue({ value }: { value: Value }) {
  if (value === true) return <Check className="mx-auto size-4 text-green-600" />
  if (value === false) return <X className="mx-auto size-4 text-texto-suave/50" />
  return <span>{value}</span>
}

function BillingBanner({ status }: { status: BillingStatus }) {
  if (status.pastDueSince) return <div className="rounded-xl border border-destructive/40 bg-destructive/5 p-4"><p className="flex items-center gap-2 font-medium text-destructive"><AlertTriangle className="size-4" />Não conseguimos renovar sua assinatura</p><p className="mt-2 text-sm text-texto-suave">Sua loja mantém os recursos por mais {status.graceDaysLeft ?? 0} dia(s). Regularize a cobrança para evitar o retorno ao Grátis.</p></div>
  if (status.inTrial) return <div className="rounded-xl border border-dourado/40 bg-dourado/5 p-4"><p className="flex items-center gap-2 font-medium text-bordo"><Gem className="size-4" />Você está testando o Profissional</p><p className="mt-2 text-sm text-texto-suave">Faltam <strong>{status.trialDaysLeft ?? 0} dia(s)</strong>. Depois, a loja volta ao Grátis sem apagar dados.</p></div>
  return null
}

export function PlanManager({ status, history = [] }: { status: BillingStatus; history?: BillingEvent[] }) {
  const [loading, setLoading] = useState<TenantPlan | null>(null)
  const [cancelling, setCancelling] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const hasPaidPlan = status.plan !== 'free'

  async function changePlan(plan: PaidPlan) {
    setLoading(plan); setError(null)
    try {
      const res = await adminFetch('/api/admin/billing', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ plan }) })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error ?? 'Não foi possível alterar o plano.')
      if (data.checkoutUrl) window.location.assign(data.checkoutUrl)
      else window.location.reload()
    } catch (e) { setError(e instanceof Error ? e.message : 'Erro inesperado.'); setLoading(null) }
  }

  async function cancel() {
    if (!window.confirm('Cancelar a assinatura e voltar ao plano Grátis?')) return
    setCancelling(true); setError(null)
    try {
      const res = await adminFetch('/api/admin/billing/cancel', { method: 'POST' })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error ?? 'Não foi possível cancelar agora.')
      window.location.reload()
    } catch (e) { setError(e instanceof Error ? e.message : 'Erro inesperado.'); setCancelling(false) }
  }

  return <div className="space-y-8">
    <header className="flex items-center gap-3"><Gem className="size-6 text-bordo" /><div><h1 className="font-heading text-3xl text-bordo">Plano</h1><p className="text-texto-suave">Sua loja está no plano <Badge variant={status.effectivePlan === 'free' ? 'neutral' : 'dourado'}>{status.planLabel}</Badge></p></div></header>
    <BillingBanner status={status} />
    <section className="overflow-x-auto rounded-xl border border-border bg-background"><table className="w-full min-w-[760px] text-sm"><thead><tr className="border-b border-border text-texto-suave"><th className="px-4 py-3 text-left font-medium">Recurso</th>{(['free', ...PAID] as TenantPlan[]).map((plan) => <th key={plan} className="px-4 py-3 text-center font-medium">{LABELS[plan]}{plan !== 'free' && <span className="block text-xs">{formatCurrency(status.prices[plan])}/mês</span>}</th>)}</tr></thead><tbody>{FEATURES.map((row) => <tr key={row.label} className="border-b border-border/60 last:border-0"><td className="px-4 py-3 text-foreground">{row.label}</td>{(['free', ...PAID] as TenantPlan[]).map((plan) => <td key={plan} className="px-4 py-3 text-center text-texto-suave"><FeatureValue value={row[plan]} /></td>)}</tr>)}</tbody></table></section>
    <section className="grid gap-3 sm:grid-cols-3">{PAID.map((plan) => <Button key={plan} variant={status.plan === plan ? 'outline' : plan === 'pro' ? 'default' : 'outline'} disabled={loading !== null || !status.billingEnabled || status.plan === plan} onClick={() => changePlan(plan)}>{loading === plan && <LoaderCircle className="size-4 animate-spin" />}{status.plan === plan ? `${LABELS[plan]} atual` : `${hasPaidPlan ? 'Mudar para' : 'Assinar'} ${LABELS[plan]}`}</Button>)}</section>
    {!status.billingEnabled && <p className="text-sm text-texto-suave">Assinaturas automáticas indisponíveis — fale com o suporte para alteração manual.</p>}
    {hasPaidPlan && status.hasActiveSubscription && <Button variant="outline" onClick={cancel} disabled={cancelling}>{cancelling && <LoaderCircle className="size-4 animate-spin" />}Cancelar assinatura</Button>}
    {error && <p className="text-sm text-destructive">{error}</p>}
    {history.length > 0 && <section className="rounded-xl border border-border bg-background p-6"><h2 className="font-heading text-lg">Histórico de cobrança</h2><ul className="mt-4 divide-y divide-border">{history.map((event) => { const meta = EVENT_META[event.type]; return <li key={event.id} className="flex justify-between gap-4 py-3 text-sm"><span><span className={meta.tone}>{meta.label}</span> <span className="text-texto-suave">{new Date(event.createdAt).toLocaleDateString('pt-BR')}</span></span>{event.amountCents != null && <strong>{formatCurrency(event.amountCents)}</strong>}</li> })}</ul></section>}
  </div>
}
