'use client'

import { useState } from 'react'
import useSWR from 'swr'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Modal } from '@/components/ui/modal'
import { EventForm } from '@/components/admin/event-form'
import { formatCurrency, formatDate } from '@/lib/utils/format'
import type { FloriEvent } from '@/types/event'
import type { EventFormValues } from '@/lib/validations/event'

const fetcher = (url: string) => fetch(url).then((r) => r.json())

export function EventsManager({ initial }: { initial: FloriEvent[] }) {
  const { data, mutate } = useSWR<{ events: FloriEvent[] }>(
    '/api/events',
    fetcher,
    { fallbackData: { events: initial } },
  )
  const events = data?.events ?? []

  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<FloriEvent | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function openCreate() {
    setEditing(null)
    setError(null)
    setOpen(true)
  }

  function openEdit(event: FloriEvent) {
    setEditing(event)
    setError(null)
    setOpen(true)
  }

  async function handleSubmit(values: EventFormValues) {
    setSubmitting(true)
    setError(null)
    try {
      const url = editing ? `/api/events/${editing.id}` : '/api/events'
      const method = editing ? 'PUT' : 'POST'
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values),
      })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body.error ?? 'Erro ao salvar evento.')
      }
      await mutate()
      setOpen(false)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro inesperado.')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleDelete(event: FloriEvent) {
    if (!confirm(`Excluir "${event.title}"?`)) return
    await fetch(`/api/events/${event.id}`, { method: 'DELETE' })
    await mutate()
  }

  return (
    <div className="space-y-6">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="font-heading text-3xl text-bordo">Eventos</h1>
          <p className="text-texto-suave">
            {events.length} evento(s) cadastrado(s).
          </p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="size-4" />
          Novo evento
        </Button>
      </header>

      <div className="overflow-hidden rounded-xl border border-border bg-background">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border bg-creme/50 text-texto-suave">
            <tr>
              <th className="px-4 py-3 font-medium">Evento</th>
              <th className="px-4 py-3 font-medium">Data</th>
              <th className="px-4 py-3 font-medium">Preço</th>
              <th className="px-4 py-3 font-medium">Inscritos</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium text-right">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {events.map((event) => (
              <tr key={event.id}>
                <td className="px-4 py-3 font-medium text-foreground">
                  {event.title}
                </td>
                <td className="px-4 py-3 text-texto-suave">
                  {formatDate(event.date)}
                </td>
                <td className="px-4 py-3 text-foreground">
                  {event.price === 0 ? 'Gratuito' : formatCurrency(event.price)}
                </td>
                <td className="px-4 py-3 text-foreground">
                  {event.registered}/{event.capacity}
                </td>
                <td className="px-4 py-3">
                  <Badge variant={event.isActive ? 'rosa' : 'esgotado'}>
                    {event.isActive ? 'Ativo' : 'Inativo'}
                  </Badge>
                </td>
                <td className="px-4 py-3">
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => openEdit(event)}
                      aria-label={`Editar ${event.title}`}
                      className="rounded-md p-1.5 text-texto-suave hover:bg-creme hover:text-foreground"
                    >
                      <Pencil className="size-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(event)}
                      aria-label={`Excluir ${event.title}`}
                      className="rounded-md p-1.5 text-texto-suave hover:bg-destructive/10 hover:text-destructive"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? 'Editar evento' : 'Novo evento'}
      >
        {error && (
          <p className="mb-4 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </p>
        )}
        <EventForm
          event={editing}
          onSubmit={handleSubmit}
          submitting={submitting}
        />
      </Modal>
    </div>
  )
}
