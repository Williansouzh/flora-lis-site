'use client'

import { useState } from 'react'
import useSWR from 'swr'
import { Plus, Tag, Trash2, ToggleLeft, ToggleRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { AdminPagination } from '@/components/admin/admin-pagination'
import { formatCurrency, plural } from '@/lib/utils/format'
import { EmptyState } from '@/components/admin/empty-state'
import type {
  Coupon,
  CreateCouponInput,
  PaginatedCoupons,
} from '@/lib/repositories/coupon.repository.api'
import { adminFetch } from '@/lib/api/admin-fetch'

const fetcher = (url: string) => adminFetch(url).then((r) => r.json())

const EMPTY_FORM: CreateCouponInput = {
  code: '',
  type: 'percent',
  value: 10,
  minOrder: 0,
  maxUses: null,
  expiresAt: null,
}

const PAGE_SIZE = 20

export function CouponsManager({ initial }: { initial: PaginatedCoupons }) {
  const [page, setPage] = useState(1)
  const { data, mutate } = useSWR<PaginatedCoupons>(
    `/api/admin/coupons?page=${page}&limit=${PAGE_SIZE}`,
    fetcher,
    { fallbackData: initial, keepPreviousData: true },
  )
  const coupons = data?.coupons ?? []
  const total = data?.total ?? 0
  const pages = data?.pages ?? 1

  const [form, setForm] = useState<CreateCouponInput>(EMPTY_FORM)
  const [creating, setCreating] = useState(false)
  const [showForm, setShowForm] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    setCreating(true)
    setError(null)
    try {
      const res = await adminFetch('/api/admin/coupons', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          code: form.code.toUpperCase(),
          value: Number(form.value),
          minOrder: Number(form.minOrder ?? 0),
          maxUses: form.maxUses ? Number(form.maxUses) : null,
          expiresAt: form.expiresAt || null,
        }),
      })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body.message ?? body.error ?? 'Erro ao criar cupom.')
      }
      setForm(EMPTY_FORM)
      setShowForm(false)
      setPage(1)
      await mutate()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setCreating(false)
    }
  }

  async function toggleActive(c: Coupon) {
    await adminFetch(`/api/admin/coupons/${c.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isActive: !c.isActive }),
    })
    await mutate()
  }

  async function remove(c: Coupon) {
    if (!confirm(`Excluir cupom "${c.code}"?`)) return
    await adminFetch(`/api/admin/coupons/${c.id}`, { method: 'DELETE' })
    await mutate()
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-heading text-3xl text-bordo">Cupons de desconto</h1>
          <p className="text-texto-suave">
            {plural(total, 'cupom cadastrado', 'cupons cadastrados')}
          </p>
        </div>
        <Button onClick={() => setShowForm((v) => !v)} size="sm">
          <Plus className="size-4" />
          Novo cupom
        </Button>
      </div>

      {showForm && (
        <form
          onSubmit={handleCreate}
          className="rounded-xl border border-border bg-background p-5 space-y-4"
        >
          <h2 className="font-heading text-lg text-foreground">Criar cupom</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label>Código</Label>
              <Input
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                placeholder="FLORES10"
                required
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Tipo</Label>
              <select
                value={form.type}
                onChange={(e) => setForm({ ...form, type: e.target.value as 'percent' | 'fixed' })}
                className="h-10 rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="percent">Percentual (%)</option>
                <option value="fixed">Valor fixo (R$)</option>
              </select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>{form.type === 'percent' ? 'Desconto (%)' : 'Desconto (R$)'}</Label>
              <Input
                type="number"
                min={1}
                max={form.type === 'percent' ? 100 : undefined}
                step={form.type === 'percent' ? 1 : 0.01}
                value={form.type === 'percent' ? form.value : form.value / 100}
                onChange={(e) => {
                  const n = parseFloat(e.target.value)
                  setForm({ ...form, value: form.type === 'percent' ? n : Math.round(n * 100) })
                }}
                required
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Pedido mínimo (R$)</Label>
              <Input
                type="number"
                min={0}
                step={0.01}
                value={(form.minOrder ?? 0) / 100}
                onChange={(e) => setForm({ ...form, minOrder: Math.round(parseFloat(e.target.value) * 100) })}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Máx. de usos (deixe vazio = ilimitado)</Label>
              <Input
                type="number"
                min={1}
                value={form.maxUses ?? ''}
                onChange={(e) => setForm({ ...form, maxUses: e.target.value ? Number(e.target.value) : null })}
                placeholder="Ilimitado"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Expira em (opcional)</Label>
              <Input
                type="datetime-local"
                value={form.expiresAt ? form.expiresAt.replace('Z', '') : ''}
                onChange={(e) => setForm({ ...form, expiresAt: e.target.value ? new Date(e.target.value).toISOString() : null })}
              />
            </div>
          </div>
          {error && (
            <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>
          )}
          <div className="flex gap-2">
            <Button type="submit" disabled={creating}>Criar cupom</Button>
            <Button type="button" variant="outline" onClick={() => setShowForm(false)}>Cancelar</Button>
          </div>
        </form>
      )}

      {coupons.length === 0 ? (
        // Com o formulário aberto o estado vazio some: explicar "está vazio"
        // logo abaixo do formulário que preenche esse vazio é ruído.
        !showForm && (
          <EmptyState
            icon={Tag}
            title="Nenhum cupom por enquanto"
            description="Cupons dão desconto por código no checkout — úteis para datas comemorativas ou para reativar quem comprou uma vez."
            action={
              <Button size="sm" onClick={() => setShowForm(true)}>
                Criar primeiro cupom
              </Button>
            }
          />
        )
      ) : (
        <ul className="space-y-3">
          {coupons.map((c) => (
            <li
              key={c.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-background px-5 py-4"
            >
              <div className="flex items-center gap-3">
                <span className="font-mono font-bold tracking-wider text-bordo">{c.code}</span>
                <Badge variant={c.isActive ? 'sucesso' : 'esgotado'}>
                  {c.isActive ? 'Ativo' : 'Inativo'}
                </Badge>
                <span className="text-sm text-texto-suave">
                  {c.type === 'percent' ? `${c.value}% off` : `${formatCurrency(c.value)} off`}
                  {c.minOrder > 0 ? ` · mín. ${formatCurrency(c.minOrder)}` : ''}
                  {c.maxUses !== null ? ` · ${c.usedCount}/${c.maxUses} usos` : ` · ${c.usedCount} usos`}
                  {c.expiresAt ? ` · expira ${new Date(c.expiresAt).toLocaleDateString('pt-BR')}` : ''}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => toggleActive(c)}
                  className="text-texto-suave hover:text-bordo"
                  title={c.isActive ? 'Desativar' : 'Ativar'}
                >
                  {c.isActive ? <ToggleRight className="size-5 text-bordo" /> : <ToggleLeft className="size-5" />}
                </button>
                <button
                  onClick={() => remove(c)}
                  className="text-texto-suave hover:text-destructive"
                  title="Excluir"
                >
                  <Trash2 className="size-4" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <AdminPagination page={page} pages={pages} onPageChange={setPage} />
    </div>
  )
}
