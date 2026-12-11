import { useState } from 'react'
import { ChevronDown, ChevronUp, Gem, LoaderCircle, LogIn, PauseCircle, PlayCircle, Sprout, Trash2 } from 'lucide-react'
import { TENANT_PLANS } from '@/types/plan'
import { useTranslations } from 'next-intl'
import { adminFetch } from '@/lib/api/admin-fetch'
import { plural } from '@/lib/utils/format'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import type { PlatformTenant, PlatformTenantPatch } from '@/lib/repositories/tenant.repository.api'
import { isLocalHost, storeOriginFor } from '@/lib/platform-host'
import { TenantUsers } from './tenant-users'

/* Nomes de plano vivem em `plans.*` — eram três cópias no repositório. */

export function TenantRow({ tenant, platformDomain, requestHost = '', expanded, busy, onToggle, onPatch, onRequestDelete }: {
  tenant: PlatformTenant; platformDomain: string; requestHost?: string; expanded: boolean; busy: boolean
  onToggle: () => void; onPatch: (patch: PlatformTenantPatch) => void; onRequestDelete: () => void
}) {
  const t = useTranslations('admin.platform')
  const tp = useTranslations('plans')
  const suspended = tenant.status === 'suspended'
  const localStoreUrl = isLocalHost(requestHost)
    ? storeOriginFor(tenant.slug, requestHost)
    : null
  const storeUrl = localStoreUrl ?? (tenant.customDomain ? `https://${tenant.customDomain}` : `https://${tenant.slug}.${platformDomain}`)
  const storeHost = new URL(storeUrl).host
  const [impersonating, setImpersonating] = useState(false)
  const [impersonateError, setImpersonateError] = useState<string | null>(null)
  // Antes, qualquer falha era engolida e o botão seguia clicável: em 04/12 um
  // 404 ("loja sem master") virou 15 cliques e 429. Agora trava enquanto
  // espera e diz o motivo.
  async function handleImpersonate() {
    setImpersonating(true)
    setImpersonateError(null)
    try {
      const response = await adminFetch(`/api/admin/platform/tenants/${tenant.id}/impersonate`, { method: 'POST' })
      const data = await response.json().catch(() => ({})) as { code?: string; storeUrl?: string; error?: string }
      if (response.ok && data.code && data.storeUrl) {
        const destination = localStoreUrl ?? data.storeUrl
        window.open(`${destination}/admin/entrar#g=${encodeURIComponent(data.code)}`, '_blank', 'noopener')
        return
      }
      setImpersonateError(response.status === 429 ? t('row.impersonateRateLimited') : (data.error ?? t('row.impersonateFailed')))
    } catch {
      setImpersonateError(t('row.impersonateFailed'))
    } finally {
      setImpersonating(false)
    }
  }
  return <>
    <tr className="border-b border-border/60">
      <td className="px-4 py-3"><p className="font-medium text-foreground">{tenant.name}</p>
        <a href={storeUrl} target="_blank" rel="noopener noreferrer" className="text-xs text-texto-suave underline-offset-2 hover:underline">
          {storeHost}
        </a></td>
      <td className="px-4 py-3"><Badge variant={tenant.plan !== 'free' ? 'dourado' : 'neutral'}>
        {tenant.plan !== 'free' ? <Gem className="size-3" /> : <Sprout className="size-3" />}{tp(tenant.plan)}
      </Badge></td>
      <td className="px-4 py-3"><Badge variant={suspended ? 'esgotado' : 'vinho'}>{suspended ? 'Suspensa' : 'Ativa'}</Badge></td>
      <td className="px-4 py-3 text-texto-suave">{tenant.stats.products}</td>
      <td className="px-4 py-3 text-texto-suave">{tenant.stats.orders}</td>
      <td className="px-4 py-3 text-texto-suave">{tenant.stats.ordersThisMonth}</td>
      <td className="px-4 py-3 text-texto-suave">{new Date(tenant.createdAt).toLocaleDateString('pt-BR')}</td>
      <td className="px-4 py-3"><span className="flex items-center justify-end gap-1">
        {busy && <LoaderCircle aria-label={t('row.updating')} className="size-4 animate-spin text-texto-suave" />}
        <Button variant="ghost" size="icon" onClick={onToggle}
          aria-label={expanded ? 'Recolher detalhes' : 'Expandir detalhes'} aria-expanded={expanded}>
          {expanded ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
        </Button>
      </span></td>
    </tr>
    {expanded && <tr className="border-b border-border/60 bg-creme/50"><td colSpan={8} className="px-4 py-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="sm" onClick={handleImpersonate} disabled={impersonating} aria-busy={impersonating}>
          {impersonating ? <LoaderCircle className="size-3.5 animate-spin" /> : <LogIn className="size-3.5" />}{t('row.impersonate')}
        </Button>
        <label className="flex items-center gap-2 text-sm text-texto-suave">{t('row.plan')}
          <select value={tenant.plan} disabled={busy}
            onChange={(event) => onPatch({ plan: event.target.value as PlatformTenant['plan'] })}
            className="rounded-md border border-border bg-background px-3 py-2 text-foreground">
            {TENANT_PLANS.map((value) => <option key={value} value={value}>{tp(value)}</option>)}
          </select>
        </label>
        <Button variant={suspended ? 'outline' : 'destructive'} size="sm" disabled={busy} onClick={() => {
          if (suspended || window.confirm(`Suspender a loja "${tenant.name}"? O site dela sai do ar.`)) {
            onPatch({ status: suspended ? 'active' : 'suspended' })
          }
        }}>
          {suspended ? <><PlayCircle className="size-3.5" /> {t('row.reactivate')}</> : <><PauseCircle className="size-3.5" /> {t('row.suspend')}</>}
        </Button>
        {suspended && <Button variant="destructive" size="sm" disabled={busy} onClick={onRequestDelete}>
          <Trash2 className="size-3.5" /> {t('row.delete')}
        </Button>}
        <span className="ml-auto text-xs text-texto-suave">
          {t('row.userCount', { count: tenant.stats.admins })} ·{' '}
          {t('row.onboardingState', {
            done: tenant.onboardingCompleted ? 'yes' : 'no',
          })}
        </span>
      </div>
      {impersonateError && <p role="alert" className="mt-2 text-sm text-destructive">{impersonateError}</p>}
      <TenantUsers tenantId={tenant.id} />
    </td></tr>}
  </>
}
