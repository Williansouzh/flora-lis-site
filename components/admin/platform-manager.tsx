'use client'

import { formatCurrency, plural } from '@/lib/utils/format'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import useSWR from 'swr'
import {
  Building2,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { adminFetch } from '@/lib/api/admin-fetch'
import type {
  PlatformTenant,
  PlatformTenantPatch,
  PaginatedPlatformTenants,
} from '@/lib/repositories/tenant.repository.api'
import { DeleteTenantModal } from './platform/delete-tenant-modal'
import { platformFetcher } from './platform/platform-fetcher'
import { TenantRow } from './platform/tenant-row'

/**
 * Painel de plataforma (superadmin): todas as lojas do SaaS com plano,
 * status, contagens e gestão de usuários (redefinição de senha de suporte).
 */
export function PlatformManager({
  initial,
  platformDomain,
}: {
  initial: PaginatedPlatformTenants
  platformDomain: string
}) {
  const t = useTranslations('admin.platform')
  const [page, setPage] = useState(initial.page)
  const { data, mutate, isLoading } = useSWR<PaginatedPlatformTenants>(
    `/api/admin/platform/tenants?page=${page}&limit=${initial.limit}`,
    platformFetcher,
    {
      fallbackData: page === initial.page ? initial : undefined,
      keepPreviousData: true,
    },
  )
  const tenants = data?.tenants ?? []
  const summary = data?.summary ?? initial.summary
  const total = data?.total ?? initial.total
  const pages = data?.pages ?? initial.pages

  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<PlatformTenant | null>(null)

  function changePage(next: number) {
    setExpandedId(null)
    setPage(next)
  }

  async function patchTenant(tenant: PlatformTenant, patch: PlatformTenantPatch) {
    setBusyId(tenant.id)
    setError(null)
    try {
      const res = await adminFetch(`/api/admin/platform/tenants/${tenant.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body.error ?? 'Erro ao atualizar a loja.')
      }
      await mutate()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro inesperado.')
    } finally {
      setBusyId(null)
    }
  }

  async function deleteTenant(tenant: PlatformTenant): Promise<boolean> {
    setError(null)
    const res = await adminFetch(
      `/api/admin/platform/tenants/${tenant.id}?confirm=${encodeURIComponent(tenant.slug)}`,
      { method: 'DELETE' },
    )
    if (!res.ok) {
      const body = await res.json().catch(() => ({}))
      setError(body.error ?? 'Erro ao excluir a loja.')
      return false
    }
    const body = (await res.json().catch(() => ({}))) as {
      uploadsDeleted?: boolean
    }
    if (body.uploadsDeleted === false) {
      setError(
        `A loja "${tenant.name}" foi excluída, mas as imagens no storage não puderam ser removidas. Limpe o prefixo uploads/${tenant.id}/ manualmente.`,
      )
    }
    await mutate()
    return true
  }

  return (
    <div className="space-y-8">
      <header className="flex items-center gap-3">
        <Building2 className="size-6 text-bordo" />
        <div>
          <h1 className="font-heading text-3xl text-bordo">{t('title')}</h1>
          <p className="text-texto-suave">
            {t('description')}
          </p>
        </div>
      </header>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label={t('metrics.mrr')} value={formatCurrency(summary.mrrCents)} />
        <StatCard label={t('metrics.stores')} value={String(summary.tenants)} />
        <StatCard label={t('metrics.onPro')} value={String(summary.proTenants)} />
        <StatCard label={t('metrics.onTrial')} value={String(summary.trials)} />
        <StatCard label={t('metrics.new30d')} value={String(summary.newLast30d)} />
        <StatCard label={t('metrics.pastDue')} value={String(summary.pastDue)} />
        <StatCard label={t('metrics.ordersMonth')} value={String(summary.ordersThisMonth)} />
        <StatCard label={t('metrics.ordersAll')} value={String(summary.orders)} />
      </div>

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      <section className="overflow-x-auto rounded-xl border border-border bg-background">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-texto-suave">
              <th className="px-4 py-3 font-medium">{t('table.store')}</th>
              <th className="px-4 py-3 font-medium">{t('table.plan')}</th>
              <th className="px-4 py-3 font-medium">{t('table.status')}</th>
              <th className="px-4 py-3 font-medium">{t('table.products')}</th>
              <th className="px-4 py-3 font-medium">{t('table.orders')}</th>
              <th className="px-4 py-3 font-medium">{t('metrics.ordersMonth')}</th>
              <th className="px-4 py-3 font-medium">{t('table.createdAt')}</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {isLoading && tenants.length === 0 && (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-texto-suave">
                  {t('table.loading')}
                </td>
              </tr>
            )}
            {tenants.map((tenant) => (
              <TenantRow
                key={tenant.id}
                tenant={tenant}
                platformDomain={platformDomain}
                expanded={expandedId === tenant.id}
                busy={busyId === tenant.id}
                onToggle={() =>
                  setExpandedId((id) => (id === tenant.id ? null : tenant.id))
                }
                onPatch={(patch) => void patchTenant(tenant, patch)}
                onRequestDelete={() => setDeleting(tenant)}
              />
            ))}
          </tbody>
        </table>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
        <p className="text-texto-suave">
          {total === 0
            ? 'Nenhuma loja.'
            : `Página ${page} de ${Math.max(1, pages)} · ${plural(total, 'loja')}`}
        </p>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={page <= 1 || isLoading}
            onClick={() => changePage(page - 1)}
          >
            <ChevronLeft className="size-4" /> {t('table.previous')}
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={page >= pages || isLoading}
            onClick={() => changePage(page + 1)}
          >
            {t('table.next')} <ChevronRight className="size-4" />
          </Button>
        </div>
      </div>

      {deleting && (
        <DeleteTenantModal
          tenant={deleting}
          onClose={() => setDeleting(null)}
          onConfirm={async () => {
            const ok = await deleteTenant(deleting)
            if (ok) setDeleting(null)
          }}
        />
      )}
    </div>
  )
}

function StatCard({ label, value }: { label: string; value: string }) {
  const t = useTranslations('admin.platform')
  return <div className="rounded-xl border border-border bg-background p-4">
    <p className="text-sm text-texto-suave">{label}</p>
    <p className="mt-1 font-heading text-2xl text-foreground">{value}</p>
  </div>
}
