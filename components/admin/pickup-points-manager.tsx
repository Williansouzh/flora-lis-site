'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import useSWR from 'swr'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { LoaderCircle, MapPin, Pencil, Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Modal } from '@/components/ui/modal'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/select'
import { FormField } from '@/components/ui/form-field'
import { FormGrid, FormGridItem } from '@/components/ui/form-section'
import { InputCEP } from '@/components/ui/input-cep'
import { ToggleField } from '@/components/ui/toggle-field'
import { BRAZILIAN_STATES } from '@/lib/constants'
import {
  pickupPointSchema,
  type PickupPointFormValues,
} from '@/lib/validations/pickup-point'
import type { PickupPoint } from '@/types/pickup-point'
import { EmptyState } from '@/components/admin/empty-state'
import { adminFetch } from '@/lib/api/admin-fetch'

const fetcher = (url: string) => adminFetch(url).then((r) => r.json())

export function PickupPointsManager({ initial }: { initial: PickupPoint[] }) {
  const t = useTranslations('admin.logistics')
  const { data, mutate } = useSWR<{ pickupPoints: PickupPoint[] }>(
    '/api/pickup-points',
    fetcher,
    { fallbackData: { pickupPoints: initial } },
  )
  const points = data?.pickupPoints ?? []

  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<PickupPoint | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function openCreate() {
    setEditing(null)
    setError(null)
    setOpen(true)
  }

  function openEdit(point: PickupPoint) {
    setEditing(point)
    setError(null)
    setOpen(true)
  }

  async function handleSubmit(values: PickupPointFormValues) {
    setSubmitting(true)
    setError(null)
    try {
      const url = editing
        ? `/api/pickup-points/${editing.id}`
        : '/api/pickup-points'
      const res = await adminFetch(url, {
        method: editing ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values),
      })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body.error ?? 'Erro ao salvar ponto.')
      }
      await mutate()
      setOpen(false)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro inesperado.')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleDelete(point: PickupPoint) {
    if (!confirm(`Excluir "${point.name}"?`)) return
    await adminFetch(`/api/pickup-points/${point.id}`, { method: 'DELETE' })
    await mutate()
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-2xl text-bordo sm:text-3xl">{t('pickup.title')}</h1>
          <p className="text-texto-suave">
            {points.length} local(is) disponível(is) no checkout.
          </p>
        </div>
        <Button onClick={openCreate} className="w-full sm:w-auto">
          <Plus className="size-4" />{t('pickup.new')}</Button>
      </header>

      {points.length === 0 ? (
        <EmptyState
          icon={MapPin}
          title={t('pickup.empty')}
          description="Sem nenhum ponto cadastrado, o checkout oferece apenas entrega. Cadastre um endereço para o cliente poder buscar na loja."
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {points.map((point) => (
            <div
              key={point.id}
              className="flex flex-col gap-2 rounded-xl border border-border bg-background p-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <MapPin className="size-4 shrink-0 text-dourado" />
                  <span className="font-medium text-foreground">{point.name}</span>
                </div>
                <Badge variant={point.isActive ? 'sucesso' : 'esgotado'}>
                  {point.isActive ? t('pickup.active') : 'Inativo'}
                </Badge>
              </div>
              <p className="text-sm text-texto-suave">
                {point.street}, {point.number}
                {point.complement ? ` — ${point.complement}` : ''} ·{' '}
                {point.neighborhood}, {point.city}/{point.state}
              </p>
              {point.hours && (
                <p className="text-xs text-texto-suave">🕒 {point.hours}</p>
              )}
              <div className="mt-1 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => openEdit(point)}
                  aria-label={`Editar ${point.name}`}
                  className="inline-flex size-10 items-center justify-center rounded-md text-texto-suave hover:bg-creme hover:text-foreground"
                >
                  <Pencil className="size-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(point)}
                  aria-label={`Excluir ${point.name}`}
                  className="inline-flex size-10 items-center justify-center rounded-md text-texto-suave hover:bg-destructive/10 hover:text-destructive"
                >
                  <Trash2 className="size-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? 'Editar ponto' : 'Novo ponto de retirada'}
      >
        {error && (
          <p className="mb-4 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </p>
        )}
        <PickupPointForm
          point={editing}
          onSubmit={handleSubmit}
          submitting={submitting}
        />
      </Modal>
    </div>
  )
}

function PickupPointForm({
  point,
  onSubmit,
  submitting,
}: {
  point: PickupPoint | null
  onSubmit: (values: PickupPointFormValues) => Promise<void>
  submitting: boolean
}) {
  const t = useTranslations('admin.logistics')
  const {
    register,
    handleSubmit,
    setValue,
    control,
    formState: { errors },
  } = useForm<PickupPointFormValues>({
    resolver: zodResolver(pickupPointSchema),
    defaultValues: point
      ? {
          name: point.name,
          street: point.street,
          number: point.number,
          complement: point.complement ?? '',
          neighborhood: point.neighborhood,
          city: point.city,
          state: point.state as PickupPointFormValues['state'],
          zipCode: point.zipCode,
          hours: point.hours ?? '',
          isActive: point.isActive,
        }
      : { state: 'SP', isActive: true },
  })
  const isActive = useWatch({ control, name: 'isActive' })

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      <FormField id="pp-name" label={t('pickup.name')} required error={errors.name?.message}>
        <Input {...register('name')} />
      </FormField>

      <FormGrid>
        <FormGridItem span={4}>
          <FormField id="pp-zip" label={t('pickup.zipCode')} required helper={t('pickup.zipHelper')} error={errors.zipCode?.message}>
            <Controller
              control={control}
              name="zipCode"
              render={({ field }) => (
                <InputCEP
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  onResolved={(address) => {
                    if (address.street) setValue('street', address.street, { shouldValidate: true })
                    if (address.neighborhood) setValue('neighborhood', address.neighborhood, { shouldValidate: true })
                    setValue('city', address.city, { shouldValidate: true })
                    setValue('state', address.state as PickupPointFormValues['state'], { shouldValidate: true })
                  }}
                />
              )}
            />
          </FormField>
        </FormGridItem>
        <FormGridItem span={6}>
          <FormField id="pp-street" label={t('pickup.street')} required error={errors.street?.message}>
            <Input {...register('street')} />
          </FormField>
        </FormGridItem>
        <FormGridItem span={2}>
          <FormField id="pp-number" label={t('pickup.number')} required error={errors.number?.message}>
            <Input {...register('number')} />
          </FormField>
        </FormGridItem>
        <FormGridItem span={6}>
          <FormField id="pp-complement" label={t('pickup.complement')} helper={t('pickup.complementHelper')}>
            <Input {...register('complement')} />
          </FormField>
        </FormGridItem>
        <FormGridItem span={6}>
          <FormField id="pp-neighborhood" label={t('pickup.district')} required error={errors.neighborhood?.message}>
            <Input {...register('neighborhood')} />
          </FormField>
        </FormGridItem>
        <FormGridItem span={8}>
          <FormField id="pp-city" label={t('pickup.city')} required error={errors.city?.message}>
            <Input {...register('city')} />
          </FormField>
        </FormGridItem>
        <FormGridItem span={4}>
          <FormField id="pp-state" label={t('pickup.state')} required error={errors.state?.message}>
            <NativeSelect {...register('state')}>
              {BRAZILIAN_STATES.map((uf) => (
                <option key={uf} value={uf}>{uf}</option>
              ))}
            </NativeSelect>
          </FormField>
        </FormGridItem>
        <FormGridItem span={12}>
          <FormField id="pp-hours" label={t('pickup.hours')} helper={t('pickup.complementHelper')}>
            <Input placeholder={t('pickup.hoursPlaceholder')} {...register('hours')} />
          </FormField>
        </FormGridItem>
      </FormGrid>

      <ToggleField
        id="pp-active"
        label={t('pickup.active')}
        description={t('pickup.activeHelper')}
        checked={isActive}
        onCheckedChange={(checked) => setValue('isActive', checked)}
      />

      <div className="flex flex-col pt-2 sm:flex-row sm:justify-end">
        <Button type="submit" disabled={submitting}>
          {submitting && <LoaderCircle className="size-4 animate-spin" />}
          {point ? 'Salvar alterações' : 'Criar ponto'}
        </Button>
      </div>
    </form>
  )
}
