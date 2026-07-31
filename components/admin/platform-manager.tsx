'use client'

import { formatCurrency, plural } from '@/lib/utils/format'
import { useState } from 'react'
import useSWR from 'swr'
import {
  Building2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Gem,
  KeyRound,
  LoaderCircle,
  LogIn,
  PauseCircle,
  PlayCircle,
  Sprout,
  Trash2,
  Users,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Modal } from '@/components/ui/modal'
import { adminFetch } from '@/lib/api/admin-fetch'
import type {
  PlatformTenant,
  PlatformTenantPatch,
  PlatformTenantUser,
  PaginatedPlatformTenants,
} from '@/lib/repositories/tenant.repository.api'

const fetcher = (url: string) => adminFetch(url).then((r) => r.json())

const ROLE_LABELS: Record<PlatformTenantUser['role'], string> = {
  superadmin: 'Superadmin',
  master: 'Proprietário',
  gerente: 'Gerente',
}
const PLAN_LABELS = { free: 'Grátis', essential: 'Essencial', pro: 'Profissional', complete: 'Completo' } as const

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
  const [page, setPage] = useState(initial.page)
  const { data, mutate, isLoading } = useSWR<PaginatedPlatformTenants>(
    `/api/admin/platform/tenants?page=${page}&limit=${initial.limit}`,
    fetcher,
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
          <h1 className="font-heading text-3xl text-bordo">Plataforma</h1>
          <p className="text-texto-suave">
            Gestão das lojas, usuários e planos do SaaS.
          </p>
        </div>
      </header>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="MRR estimado" value={formatCurrency(summary.mrrCents)} />
        <StatCard label="Lojas" value={String(summary.tenants)} />
        <StatCard label="No Profissional" value={String(summary.proTenants)} />
        <StatCard label="Em teste gratuito" value={String(summary.trials)} />
        <StatCard label="Novas (30 dias)" value={String(summary.newLast30d)} />
        <StatCard label="Inadimplentes" value={String(summary.pastDue)} />
        <StatCard label="Pedidos (mês)" value={String(summary.ordersThisMonth)} />
        <StatCard label="Pedidos (todas)" value={String(summary.orders)} />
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
              <th className="px-4 py-3 font-medium">Loja</th>
              <th className="px-4 py-3 font-medium">Plano</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Produtos</th>
              <th className="px-4 py-3 font-medium">Pedidos</th>
              <th className="px-4 py-3 font-medium">Pedidos (mês)</th>
              <th className="px-4 py-3 font-medium">Criada em</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {isLoading && tenants.length === 0 && (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-texto-suave">
                  Carregando lojas…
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
            <ChevronLeft className="size-4" /> Anterior
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={page >= pages || isLoading}
            onClick={() => changePage(page + 1)}
          >
            Próxima <ChevronRight className="size-4" />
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

/**
 * Confirmação de exclusão definitiva. Exige digitar o slug exato — a API
 * também o exige, mas repetir o gate aqui evita um clique acidental num
 * botão destrutivo e irreversível.
 */
function DeleteTenantModal({
  tenant,
  onClose,
  onConfirm,
}: {
  tenant: PlatformTenant
  onClose: () => void
  onConfirm: () => Promise<void>
}) {
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const matches = typed.trim() === tenant.slug

  return (
    <Modal open onClose={onClose} title="Excluir loja definitivamente">
      <div className="space-y-4">
        <p className="text-sm text-texto-suave">
          Isto apaga <strong className="text-foreground">todos</strong> os dados
          de <strong className="text-foreground">{tenant.name}</strong> —
          pedidos, produtos, clientes, usuários e imagens. A ação é
          irreversível e não pode ser desfeita.
        </p>
        <div>
          <Label htmlFor="confirm-slug">
            Digite <code className="text-bordo">{tenant.slug}</code> para
            confirmar
          </Label>
          <Input
            id="confirm-slug"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            autoComplete="off"
            autoFocus
          />
        </div>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={!matches || busy}
            onClick={() => {
              setBusy(true)
              void onConfirm().finally(() => setBusy(false))
            }}
          >
            {busy && <LoaderCircle className="size-4 animate-spin" />}
            Excluir definitivamente
          </Button>
        </div>
      </div>
    </Modal>
  )
}

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-border bg-background p-4">
      <p className="text-sm text-texto-suave">{label}</p>
      <p className="mt-1 font-heading text-2xl text-foreground">{value}</p>
    </div>
  )
}

function TenantRow({
  tenant,
  platformDomain,
  expanded,
  busy,
  onToggle,
  onPatch,
  onRequestDelete,
}: {
  tenant: PlatformTenant
  platformDomain: string
  expanded: boolean
  busy: boolean
  onToggle: () => void
  onPatch: (patch: PlatformTenantPatch) => void
  onRequestDelete: () => void
}) {
  const suspended = tenant.status === 'suspended'
  const storeUrl = tenant.customDomain
    ? `https://${tenant.customDomain}`
    : `https://${tenant.slug}.${platformDomain}`

  /** Suporte: abre o painel da loja com uma sessão de impersonation. */
  async function handleImpersonate() {
    const res = await adminFetch(
      `/api/admin/platform/tenants/${tenant.id}/impersonate`,
      { method: 'POST' },
    )
    const data = await res.json().catch(() => ({}))
    if (res.ok && data.accessToken && data.storeUrl) {
      window.open(
        `${data.storeUrl}/admin/entrar?t=${encodeURIComponent(data.accessToken)}`,
        '_blank',
        'noopener',
      )
    }
  }

  return (
    <>
      <tr className="border-b border-border/60">
        <td className="px-4 py-3">
          <p className="font-medium text-foreground">{tenant.name}</p>
          <a
            href={storeUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs text-texto-suave underline-offset-2 hover:underline"
          >
            {tenant.customDomain ?? `${tenant.slug}.${platformDomain}`}
          </a>
        </td>
        <td className="px-4 py-3">
          <Badge variant={tenant.plan !== 'free' ? 'dourado' : 'neutral'}>
            {tenant.plan !== 'free' ? <Gem className="size-3" /> : <Sprout className="size-3" />}
            {PLAN_LABELS[tenant.plan]}
          </Badge>
        </td>
        <td className="px-4 py-3">
          <Badge variant={suspended ? 'esgotado' : 'vinho'}>
            {suspended ? 'Suspensa' : 'Ativa'}
          </Badge>
        </td>
        <td className="px-4 py-3 text-texto-suave">{tenant.stats.products}</td>
        <td className="px-4 py-3 text-texto-suave">{tenant.stats.orders}</td>
        <td className="px-4 py-3 text-texto-suave">{tenant.stats.ordersThisMonth}</td>
        <td className="px-4 py-3 text-texto-suave">
          {new Date(tenant.createdAt).toLocaleDateString('pt-BR')}
        </td>
        <td className="px-4 py-3">
          <span className="flex items-center justify-end gap-1">
            {busy && <LoaderCircle className="size-4 animate-spin text-texto-suave" />}
            <Button
              variant="ghost"
              size="icon"
              onClick={onToggle}
              aria-label={expanded ? 'Recolher detalhes' : 'Expandir detalhes'}
              aria-expanded={expanded}
            >
              {expanded ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
            </Button>
          </span>
        </td>
      </tr>
      {expanded && (
        <tr className="border-b border-border/60 bg-creme/50">
          <td colSpan={8} className="px-4 py-4">
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" size="sm" onClick={handleImpersonate}>
                <LogIn className="size-3.5" />
                Entrar como loja
              </Button>
              <label className="flex items-center gap-2 text-sm text-texto-suave">
                Plano
                <select
                  value={tenant.plan}
                  disabled={busy}
                  onChange={(event) => onPatch({ plan: event.target.value as PlatformTenant['plan'] })}
                  className="rounded-md border border-border bg-background px-3 py-2 text-foreground"
                >
                  {Object.entries(PLAN_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </label>
              <Button
                variant={suspended ? 'outline' : 'destructive'}
                size="sm"
                disabled={busy}
                onClick={() => {
                  if (
                    suspended ||
                    window.confirm(`Suspender a loja "${tenant.name}"? O site dela sai do ar.`)
                  ) {
                    onPatch({ status: suspended ? 'active' : 'suspended' })
                  }
                }}
              >
                {suspended ? (
                  <>
                    <PlayCircle className="size-3.5" /> Reativar loja
                  </>
                ) : (
                  <>
                    <PauseCircle className="size-3.5" /> Suspender loja
                  </>
                )}
              </Button>
              {/* Exclusão definitiva só depois de suspender: espelha o gate da
                  API e evita apagar uma loja que ainda está no ar. */}
              {suspended && (
                <Button
                  variant="destructive"
                  size="sm"
                  disabled={busy}
                  onClick={onRequestDelete}
                >
                  <Trash2 className="size-3.5" /> Excluir definitivamente
                </Button>
              )}
              <span className="ml-auto text-xs text-texto-suave">
                {plural(tenant.stats.admins, 'usuário')} ·{' '}
                {tenant.onboardingCompleted ? 'onboarding concluído' : 'em onboarding'}
              </span>
            </div>
            <TenantUsers tenantId={tenant.id} />
          </td>
        </tr>
      )}
    </>
  )
}

function TenantUsers({ tenantId }: { tenantId: string }) {
  const { data, isLoading } = useSWR<{ users: PlatformTenantUser[] }>(
    `/api/admin/platform/tenants/${tenantId}/users`,
    fetcher,
  )
  const users = data?.users ?? []
  const [resettingId, setResettingId] = useState<string | null>(null)
  const [password, setPassword] = useState('')
  const [feedback, setFeedback] = useState<string | null>(null)

  async function handleReset(user: PlatformTenantUser) {
    if (password.length < 8) {
      setFeedback('A nova senha deve ter no mínimo 8 caracteres.')
      return
    }
    setFeedback(null)
    const res = await adminFetch(
      `/api/admin/platform/tenants/${tenantId}/users/${user.id}/password`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      },
    )
    if (res.ok) {
      setFeedback(`Senha de ${user.email} redefinida.`)
      setResettingId(null)
      setPassword('')
    } else {
      const body = await res.json().catch(() => ({}))
      setFeedback(body.error ?? 'Erro ao redefinir a senha.')
    }
  }

  return (
    <div className="mt-4">
      <p className="mb-2 flex items-center gap-1.5 text-sm font-medium text-foreground">
        <Users className="size-4" /> Usuários do painel
      </p>
      {isLoading ? (
        <p className="text-sm text-texto-suave">Carregando…</p>
      ) : users.length === 0 ? (
        <p className="text-sm text-texto-suave">Nenhum usuário.</p>
      ) : (
        <ul className="divide-y divide-border rounded-lg border border-border bg-background">
          {users.map((user) => (
            <li key={user.id} className="flex flex-wrap items-center gap-2 px-4 py-2.5">
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-foreground">
                  {user.name}{' '}
                  <span className="font-normal text-texto-suave">— {user.email}</span>
                </span>
                <span className="text-xs text-texto-suave">{ROLE_LABELS[user.role]}</span>
              </span>
              {resettingId === user.id ? (
                <span className="flex items-center gap-2">
                  <Input
                    name="new-password"
                    type="password"
                    autoComplete="new-password"
                    placeholder="Nova senha (mín. 8)"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="h-8 w-44 text-sm"
                    autoFocus
                  />
                  <Button size="sm" onClick={() => void handleReset(user)}>
                    Salvar
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setResettingId(null)
                      setPassword('')
                    }}
                  >
                    Cancelar
                  </Button>
                </span>
              ) : (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setResettingId(user.id)
                    setFeedback(null)
                  }}
                >
                  <KeyRound className="size-3.5" /> Redefinir senha
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {feedback && <p className="mt-2 text-xs text-texto-suave">{feedback}</p>}
    </div>
  )
}
