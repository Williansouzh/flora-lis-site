'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import useSWR from 'swr'
import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { LoaderCircle, Pencil, Plus, Trash2, Truck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { FormField } from '@/components/ui/form-field'
import { FormSection, FormGrid, FormGridItem } from '@/components/ui/form-section'
import { InputCEP } from '@/components/ui/input-cep'
import { InputCurrency } from '@/components/ui/input-currency'
import { ToggleField } from '@/components/ui/toggle-field'
import { formatCurrency } from '@/lib/utils/format'
import { deliveryZoneSchema, type DeliveryZoneFormValues } from '@/lib/validations/delivery-zone'
import type { DeliveryZone } from '@/lib/repositories/delivery-zone.repository.api'
import { EmptyState } from '@/components/admin/empty-state'
import { adminFetch } from '@/lib/api/admin-fetch'

const fetcher = (url: string) => adminFetch(url).then((r) => r.json())

/** 1310100 → "01310-100" para exibição. */
function numberToCep(value: number): string {
  const digits = String(value).padStart(8, '0')
  return `${digits.slice(0, 5)}-${digits.slice(5)}`
}

const EMPTY_FORM: DeliveryZoneFormValues = {
  name: '',
  zipStart: '',
  zipEnd: '',
  fee: 0,
  isActive: true,
}

/**
 * CRUD de zonas de entrega (frete por faixa de CEP). Sem zona correspondente
 * ao CEP do cliente, vale a taxa padrão configurada em Configurações.
 */
export function DeliveryZonesManager({ initial }: { initial: DeliveryZone[] }) {
  const t = useTranslations('admin.logistics')
  const { data, mutate } = useSWR<{ zones: DeliveryZone[] }>(
    '/api/admin/delivery-zones',
    fetcher,
    { fallbackData: { zones: initial } },
  )
  const zones = data?.zones ?? initial

  const [editingId, setEditingId] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<DeliveryZoneFormValues>({
    resolver: zodResolver(deliveryZoneSchema),
    defaultValues: EMPTY_FORM,
  })

  function startEdit(zone: DeliveryZone) {
    setEditingId(zone.id)
    setError(null)
    reset({
      name: zone.name,
      zipStart: numberToCep(zone.zipStart),
      zipEnd: numberToCep(zone.zipEnd),
      fee: zone.fee,
      isActive: zone.isActive,
    })
  }

  function cancelEdit() {
    setEditingId(null)
    setError(null)
    reset(EMPTY_FORM)
  }

  async function onSubmit(values: DeliveryZoneFormValues) {
    setSaving(true)
    setError(null)
    try {
      const res = await adminFetch(
        editingId ? `/api/admin/delivery-zones/${editingId}` : '/api/admin/delivery-zones',
        {
          method: editingId ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(values),
        },
      )
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body.error ?? 'Erro ao salvar a zona.')
      }
      await mutate()
      setEditingId(null)
      reset(EMPTY_FORM)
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
      if (editingId === zone.id) cancelEdit()
    }
  }

  return (
    <div className="space-y-8">
      <header className="flex items-center gap-3">
        <Truck className="size-6 text-bordo" />
        <div>
          <h1 className="font-heading text-3xl text-bordo">{t('zones.title')}</h1>
          <p className="text-texto-suave">
            Frete por faixa de CEP. CEPs fora das zonas usam a taxa padrão das
            Configurações.
          </p>
        </div>
      </header>

      <FormSection
        title={editingId ? 'Editar zona' : 'Nova zona'}
        description="O CEP inicial e final definem a faixa — não é um endereço a buscar, então não há preenchimento automático de rua/bairro aqui."
      >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <FormGrid>
            <FormGridItem span={4}>
              <FormField id="zone-name" label={t('zones.name')} required error={errors.name?.message}>
                <Input placeholder={t('zones.namePlaceholder')} {...register('name')} />
              </FormField>
            </FormGridItem>
            <FormGridItem span={3}>
              <FormField id="zone-start" label={t('zones.zipStart')} required error={errors.zipStart?.message}>
                <Controller
                  control={control}
                  name="zipStart"
                  render={({ field }) => (
                    <InputCEP value={field.value} onChange={field.onChange} onBlur={field.onBlur} />
                  )}
                />
              </FormField>
            </FormGridItem>
            <FormGridItem span={3}>
              <FormField id="zone-end" label={t('zones.zipEnd')} required error={errors.zipEnd?.message}>
                <Controller
                  control={control}
                  name="zipEnd"
                  render={({ field }) => (
                    <InputCEP value={field.value} onChange={field.onChange} onBlur={field.onBlur} />
                  )}
                />
              </FormField>
            </FormGridItem>
            <FormGridItem span={2}>
              <FormField id="zone-fee" label={t('zones.fee')} required error={errors.fee?.message}>
                <Controller
                  control={control}
                  name="fee"
                  render={({ field }) => (
                    <InputCurrency value={field.value} onChange={(cents) => field.onChange(cents ?? 0)} onBlur={field.onBlur} />
                  )}
                />
              </FormField>
            </FormGridItem>
          </FormGrid>

          <Controller
            control={control}
            name="isActive"
            render={({ field }) => (
              <ToggleField
                id="zone-active"
                label={t('zones.active')}
                description={t('zones.activeHelper')}
                checked={field.value}
                onCheckedChange={field.onChange}
                className="max-w-xs"
              />
            )}
          />

          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" disabled={saving}>
              {saving ? <LoaderCircle className="size-4 animate-spin" /> : <Plus className="size-4" />}
              {editingId ? 'Salvar alterações' : 'Adicionar zona'}
            </Button>
            {editingId && (
              <Button type="button" variant="outline" onClick={cancelEdit}>{t('zones.cancelEdit')}</Button>
            )}
            {error && <p className="text-sm text-destructive">{error}</p>}
          </div>
        </form>
      </FormSection>

      {/* ─── Lista ─── */}
      {zones.length === 0 ? (
        <section className="rounded-xl border border-border bg-background">
          <EmptyState
            icon={Truck}
            title={t('zones.empty')}
            description="Enquanto não houver zonas, todo pedido usa a taxa de entrega padrão das Configurações. Com zonas, cada faixa de CEP tem o seu valor."
            className="border-0"
          />
        </section>
      ) : (
        <>
          {/* Mobile: cards empilhados */}
          <ul className="space-y-3 md:hidden">
            {zones.map((zone) => (
              <li key={zone.id} className="rounded-xl border border-border bg-card p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-foreground">{zone.name}</p>
                    <p className="mt-0.5 text-xs tabular-nums text-texto-suave">
                      CEP {numberToCep(zone.zipStart)} — {numberToCep(zone.zipEnd)}
                    </p>
                  </div>
                  <Badge variant={zone.isActive ? 'vinho' : 'neutral'}>
                    {zone.isActive ? 'Ativa' : 'Inativa'}
                  </Badge>
                </div>
                <div className="mt-3 flex items-center justify-between border-t border-border/60 pt-3">
                  <span className="text-sm font-semibold text-foreground">
                    {zone.fee === 0 ? 'Grátis' : formatCurrency(zone.fee)}
                  </span>
                  <span className="flex items-center gap-1">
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
                </div>
              </li>
            ))}
          </ul>
          {/* Desktop: tabela */}
          <section className="hidden overflow-x-auto rounded-xl border border-border bg-background md:block">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-texto-suave">
                  <th className="px-4 py-3 font-medium">{t('zones.name')}</th>
                  <th className="px-4 py-3 font-medium">{t('zones.range')}</th>
                  <th className="px-4 py-3 font-medium">{t('zones.fee')}</th>
                  <th className="px-4 py-3 font-medium">{t('zones.status')}</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {zones.map((zone) => (
                  <tr key={zone.id} className="border-b border-border/60 last:border-0">
                    <td className="px-4 py-3 font-medium text-foreground">{zone.name}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-texto-suave">
                      {numberToCep(zone.zipStart)} — {numberToCep(zone.zipEnd)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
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
        </>
      )}
    </div>
  )
}
