'use client'

import { useState } from 'react'
import useSWR from 'swr'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { LoaderCircle, MapPin, Pencil, Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Modal } from '@/components/ui/modal'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { NativeSelect } from '@/components/ui/select'
import { FieldError } from '@/components/ui/field-error'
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
      <header className="flex items-center justify-between">
        <div>
          <h1 className="font-heading text-3xl text-bordo">Pontos de retirada</h1>
          <p className="text-texto-suave">
            {points.length} local(is) disponível(is) no checkout.
          </p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="size-4" />
          Novo ponto
        </Button>
      </header>

      {points.length === 0 ? (
        <EmptyState
          icon={MapPin}
          title="Nenhum ponto de retirada"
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
                  {point.isActive ? 'Ativo' : 'Inativo'}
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
                  className="rounded-md p-1.5 text-texto-suave hover:bg-creme hover:text-foreground"
                >
                  <Pencil className="size-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(point)}
                  aria-label={`Excluir ${point.name}`}
                  className="rounded-md p-1.5 text-texto-suave hover:bg-destructive/10 hover:text-destructive"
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
  const {
    register,
    handleSubmit,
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

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      <div>
        <Label htmlFor="pp-name">Nome do ponto</Label>
        <Input id="pp-name" {...register('name')} />
        <FieldError message={errors.name?.message} />
      </div>
      <div className="grid grid-cols-3 gap-4">
        <div className="col-span-2">
          <Label htmlFor="pp-street">Rua</Label>
          <Input id="pp-street" {...register('street')} />
          <FieldError message={errors.street?.message} />
        </div>
        <div>
          <Label htmlFor="pp-number">Número</Label>
          <Input id="pp-number" {...register('number')} />
          <FieldError message={errors.number?.message} />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div>
          <Label htmlFor="pp-complement">Complemento</Label>
          <Input id="pp-complement" {...register('complement')} />
        </div>
        <div>
          <Label htmlFor="pp-neighborhood">Bairro</Label>
          <Input id="pp-neighborhood" {...register('neighborhood')} />
          <FieldError message={errors.neighborhood?.message} />
        </div>
      </div>
      <div className="grid grid-cols-6 gap-4">
        <div className="col-span-3">
          <Label htmlFor="pp-city">Cidade</Label>
          <Input id="pp-city" {...register('city')} />
          <FieldError message={errors.city?.message} />
        </div>
        <div className="col-span-1">
          <Label htmlFor="pp-state">UF</Label>
          <NativeSelect id="pp-state" {...register('state')}>
            {BRAZILIAN_STATES.map((uf) => (
              <option key={uf} value={uf}>{uf}</option>
            ))}
          </NativeSelect>
        </div>
        <div className="col-span-2">
          <Label htmlFor="pp-zip">CEP</Label>
          <Input id="pp-zip" placeholder="00000-000" {...register('zipCode')} />
          <FieldError message={errors.zipCode?.message} />
        </div>
      </div>
      <div>
        <Label htmlFor="pp-hours">Horário (opcional)</Label>
        <Input id="pp-hours" placeholder="Seg–Sex 9h–18h" {...register('hours')} />
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" {...register('isActive')} className="size-4" />
        Ativo (visível no checkout)
      </label>
      <div className="flex justify-end pt-2">
        <Button type="submit" disabled={submitting}>
          {submitting && <LoaderCircle className="size-4 animate-spin" />}
          {point ? 'Salvar alterações' : 'Criar ponto'}
        </Button>
      </div>
    </form>
  )
}
