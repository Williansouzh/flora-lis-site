'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import useSWR from 'swr'
import { ImageOff, Pencil, Plus, Trash2 } from 'lucide-react'
import { SmartImage } from '@/components/ui/smart-image'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Modal } from '@/components/ui/modal'
import { EventForm } from '@/components/admin/event-form'
import { AdminPagination } from '@/components/admin/admin-pagination'
import { formatCurrency, formatDate, plural } from '@/lib/utils/format'
import type { FloriEvent } from '@/types/event'
import type { PaginatedEvents } from '@/lib/repositories/event.repository.api'
import type { EventFormValues } from '@/lib/validations/event'
import { adminFetch } from '@/lib/api/admin-fetch'

const fetcher = (url: string) => adminFetch(url).then((r) => r.json())

const PAGE_SIZE = 20

export function EventsManager({ initial }: { initial: PaginatedEvents }) {
  const tx = useTranslations('admin.events')
  const [page, setPage] = useState(1)
  const { data, mutate } = useSWR<PaginatedEvents>(
    `/api/events?page=${page}&limit=${PAGE_SIZE}`,
    fetcher,
    { fallbackData: initial, keepPreviousData: true },
  )
  const events = data?.events ?? []
  const total = data?.total ?? 0
  const pages = data?.pages ?? 1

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
      const res = await adminFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values),
      })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body.error ?? 'Erro ao salvar evento.')
      }
      if (!editing) setPage(1)
      setOpen(false)
      await mutate()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro inesperado.')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleDelete(event: FloriEvent) {
    if (!confirm(`Excluir "${event.title}"?`)) return
    await adminFetch(`/api/events/${event.id}`, { method: 'DELETE' })
    await mutate()
  }

  return (
    <div className="space-y-6">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="font-heading text-3xl text-bordo">{tx('title')}</h1>
          <p className="text-texto-suave">
            {plural(total, 'evento cadastrado', 'eventos cadastrados')}
          </p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="size-4" />{tx('new')}</Button>
      </header>

      <div className="overflow-x-auto rounded-xl border border-border bg-background">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="border-b border-border bg-creme/50 text-texto-suave">
            <tr>
              <th className="px-4 py-3 font-medium">{tx('event')}</th>
              <th className="px-4 py-3 font-medium">{tx('date')}</th>
              <th className="px-4 py-3 font-medium">{tx('price')}</th>
              <th className="px-4 py-3 font-medium">{tx('subscribers')}</th>
              <th className="px-4 py-3 font-medium">{tx('status')}</th>
              <th className="px-4 py-3 font-medium text-right">{tx('actions')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {events.map((event) => (
              <tr key={event.id}>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    <span className="relative block size-10 shrink-0 overflow-hidden bg-muted">
                      {event.image ? (
                        <SmartImage
                          src={event.image}
                          alt=""
                          fill
                          sizes="40px"
                          className="object-cover"
                        />
                      ) : (
                        <span className="flex h-full items-center justify-center text-texto-suave">
                          <ImageOff className="size-3.5" strokeWidth={1.5} />
                        </span>
                      )}
                    </span>
                    <span className="font-medium text-foreground">
                      {event.title}
                    </span>
                  </div>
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
                  <Badge variant={event.isActive ? 'sucesso' : 'esgotado'}>
                  {event.isActive ? tx('active') : 'Inativo'}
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

      <AdminPagination page={page} pages={pages} onPageChange={setPage} />

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? 'Editar evento' : tx('new')}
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
