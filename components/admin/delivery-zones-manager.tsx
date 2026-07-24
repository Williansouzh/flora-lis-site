'use client'

import { useState } from 'react'
import useSWR from 'swr'
import { LoaderCircle, Pencil, Plus, Trash2, Truck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { formatCurrency } from '@/lib/utils/format'
import type { DeliveryZone } from '@/lib/repositories/delivery-zone.repository.api'
import { EmptyState } from '@/components/admin/empty-state'
import { adminFetch } from '@/lib/api/admin-fetch'

const fetcher = (url: string) => adminFetch(url).then((r) => r.json())

/** 1310100 → "01310-100" para exibição. */
function numberToCep(value: number): string {
  const digits = String(value).padStart(8, '0')
  return `${digits.slice(0, 5)}-${digits.slice(5)}`
}

interface ZoneFormState {
  id: string | null
  name: string
  zipStart: string
  zipEnd: string
  feeInput: string
  isActive: boolean
}

const EMPTY_FORM: ZoneFormState = {
  id: null,
  name: '',
  zipStart: '',
  zipEnd: '',
  feeInput: '',
  isActive: true,
}

/**
 * CRUD de zonas de entrega (frete por faixa de CEP). Sem zona correspondente
 * ao CEP do cliente, vale a taxa padrão configurada em Configurações.
 */
export function DeliveryZonesManager({ initial }: { initial: DeliveryZone[] }) {
  const { data, mutate } = useSWR<{ zones: DeliveryZone[] }>(
    '/api/admin/delivery-zones',
    fetcher,
    { fallbackData: { zones: initial } },
  )
  const zones = data?.zones ?? initial

  const [form, setForm] = useState<ZoneFormState>(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function patchForm(patch: Partial<ZoneFormState>) {
    setForm((f) => ({ ...f, ...patch }))
  }

  function startEdit(zone: DeliveryZone) {
    setForm({
      id: zone.id,
      name: zone.name,
      zipStart: numberToCep(zone.zipStart),
      zipEnd: numberToCep(zone.zipEnd),
      feeInput: (zone.fee / 100).toFixed(2).replace('.', ','),
      isActive: zone.isActive,
    })
    setError(null)
  }

  async function handleSubmit() {
    const fee = Math.round(parseFloat(form.feeInput.replace(',', '.')) * 100)
    if (!form.name.trim() || isNaN(fee) || fee < 0) {
      setError('Preencha nome e taxa válida (≥ R$ 0,00).')
      return
    }
    if (!/^\d{5}-?\d{3}$/.test(form.zipStart) || !/^\d{5}-?\d{3}$/.test(form.zipEnd)) {
      setError('CEPs devem estar no formato 00000-000.')
      return
    }

    setSaving(true)
    setError(null)
    try {
      const isEdit = form.id !== null
      const res = await adminFetch(
        isEdit ? `/api/admin/delivery-zones/${form.id}` : '/api/admin/delivery-zones',
        {
          method: isEdit ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: form.name.trim(),
            zipStart: form.zipStart,
            zipEnd: form.zipEnd,
            fee,
            isActive: form.isActive,
          }),
        },
      )
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body.error ?? 'Erro ao salvar a zona.')
      }
      await mutate()
      setForm(EMPTY_FORM)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro inesperado.')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete(zone: DeliveryZone) {
    if (!window.confirm(`Remover a zona "${zone.name}"?`)) return
    const res = await adminFetch(`/api/admin/delivery-zones/${zone.id}`, {
      method: 'DELETE',
    })
    if (res.ok || res.status === 204) {
      await mutate()
      if (form.id === zone.id) setForm(EMPTY_FORM)
    }
  }

  return (
    <div className="space-y-8">
      <header className="flex items-center gap-3">
        <Truck className="size-6 text-bordo" />
        <div>
          <h1 className="font-heading text-3xl text-bordo">Zonas de entrega</h1>
          <p className="text-texto-suave">
            Frete por faixa de CEP. CEPs fora das zonas usam a taxa padrão das
            Configurações.
          </p>
        </div>
      </header>

      {/* ─── Formulário ─── */}
      <section className="rounded-xl border border-border bg-background p-6 space-y-4">
        <h2 className="font-heading text-lg text-foreground">
          {form.id ? 'Editar zona' : 'Nova zona'}
        </h2>
        <div className="grid gap-4 md:grid-cols-4">
          <div>
            <Label htmlFor="zone-name">Nome</Label>
            <Input
              id="zone-name"
              value={form.name}
              onChange={(e) => patchForm({ name: e.target.value })}
              placeholder="Centro"
            />
          </div>
          <div>
            <Label htmlFor="zone-start">CEP inicial</Label>
            <Input
              id="zone-start"
              value={form.zipStart}
              onChange={(e) => patchForm({ zipStart: e.target.value })}
              placeholder="01000-000"
              inputMode="numeric"
            />
          </div>
          <div>
            <Label htmlFor="zone-end">CEP final</Label>
            <Input
              id="zone-end"
              value={form.zipEnd}
              onChange={(e) => patchForm({ zipEnd: e.target.value })}
              placeholder="01499-999"
              inputMode="numeric"
            />
          </div>
          <div>
            <Label htmlFor="zone-fee">Taxa (R$)</Label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-texto-suave">
                R$
              </span>
              <Input
                id="zone-fee"
                className="pl-9"
                value={form.feeInput}
                onChange={(e) => patchForm({ feeInput: e.target.value })}
                placeholder="15,00"
                inputMode="decimal"
              />
            </div>
          </div>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={form.isActive}
            onChange={(e) => patchForm({ isActive: e.target.checked })}
            className="size-4"
          />
          Zona ativa
        </label>
        <div className="flex items-center gap-3">
          <Button onClick={handleSubmit} disabled={saving}>
            {saving ? <LoaderCircle className="size-4 animate-spin" /> : <Plus className="size-4" />}
            {form.id ? 'Salvar alterações' : 'Adicionar zona'}
          </Button>
          {form.id && (
            <Button variant="outline" onClick={() => setForm(EMPTY_FORM)}>
              Cancelar edição
            </Button>
          )}
          {error && <p className="text-sm text-destructive">{error}</p>}
        </div>
      </section>

      {/* ─── Lista ─── */}
      <section className="overflow-x-auto rounded-xl border border-border bg-background">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-texto-suave">
              <th className="px-4 py-3 font-medium">Nome</th>
              <th className="px-4 py-3 font-medium">Faixa de CEP</th>
              <th className="px-4 py-3 font-medium">Taxa</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {zones.length === 0 && (
              <tr>
                <td colSpan={5} className="p-0">
                  <EmptyState
                    icon={Truck}
                    title="Nenhuma zona de entrega"
                    description="Enquanto não houver zonas, todo pedido usa a taxa de entrega padrão das Configurações. Com zonas, cada faixa de CEP tem o seu valor."
                    className="border-0"
                  />
                </td>
              </tr>
            )}
            {zones.map((zone) => (
              <tr key={zone.id} className="border-b border-border/60 last:border-0">
                <td className="px-4 py-3 font-medium text-foreground">{zone.name}</td>
                <td className="px-4 py-3 text-texto-suave">
                  {numberToCep(zone.zipStart)} — {numberToCep(zone.zipEnd)}
                </td>
                <td className="px-4 py-3">
                  {zone.fee === 0 ? 'Grátis' : formatCurrency(zone.fee)}
                </td>
                <td className="px-4 py-3">
                  <Badge variant={zone.isActive ? 'vinho' : 'neutral'}>
                    {zone.isActive ? 'Ativa' : 'Inativa'}
                  </Badge>
                </td>
                <td className="px-4 py-3">
                  <span className="flex justify-end gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => startEdit(zone)}
                      aria-label={`Editar ${zone.name}`}
                    >
                      <Pencil className="size-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => void handleDelete(zone)}
                      aria-label={`Remover ${zone.name}`}
                    >
                      <Trash2 className="size-4 text-destructive" />
                    </Button>
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  )
}
