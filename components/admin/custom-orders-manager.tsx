'use client'

import { useState } from 'react'
import useSWR from 'swr'
import { Check, Gift, X } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { AdminPagination } from '@/components/admin/admin-pagination'
import { EmptyState } from '@/components/admin/empty-state'
import { adminFetch } from '@/lib/api/admin-fetch'
import { formatCurrency, formatDate } from '@/lib/utils/format'
import {
  CUSTOM_ORDER_BUDGET_LABELS,
  CUSTOM_ORDER_COLOR_PALETTE_LABELS,
  CUSTOM_ORDER_CONTAINER_LABELS,
  CUSTOM_ORDER_FLOWER_PREFERENCE_LABELS,
  CUSTOM_ORDER_OCCASION_LABELS,
  CUSTOM_ORDER_SIZE_LABELS,
  CUSTOM_ORDER_STATUS_LABELS,
  type CustomOrderRequest,
  type CustomOrderStatus,
} from '@/types/custom-order'

const fetcher = (url: string) => adminFetch(url).then((r) => r.json())
const PAGE_SIZE = 20

const STATUS_BADGE: Record<CustomOrderStatus, 'esgotado' | 'dourado' | 'sucesso' | 'perigo'> = {
  pending: 'esgotado',
  quoted: 'dourado',
  approved: 'sucesso',
  rejected: 'perigo',
}

interface PaginatedRequests { requests: CustomOrderRequest[]; total: number; pages: number }

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3 text-sm">
      <span className="text-texto-suave">{label}</span>
      <span className="text-right font-medium text-foreground">{value}</span>
    </div>
  )
}

function QuoteForm({ onQuote }: { onQuote: (cents: number) => Promise<void> }) {
  const [value, setValue] = useState('')
  const [saving, setSaving] = useState(false)
  const cents = Math.round(Number(value.replace(',', '.')) * 100)

  return (
    <div className="flex items-center gap-2">
      <div className="relative">
        <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-texto-suave">R$</span>
        <input
          type="number"
          min="0"
          step="0.01"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="0,00"
          className="h-9 w-28 rounded-md border border-border bg-background pl-8 pr-2 text-sm outline-none focus:border-vinho"
        />
      </div>
      <button
        type="button"
        disabled={!cents || saving}
        onClick={async () => {
          setSaving(true)
          await onQuote(cents)
          setSaving(false)
        }}
        className="rounded-md bg-vinho px-3 py-2 text-xs font-semibold text-creme disabled:opacity-40"
      >
        Enviar orçamento
      </button>
    </div>
  )
}

function CustomOrderRow({ request, onUpdated }: { request: CustomOrderRequest; onUpdated: () => Promise<unknown> }) {
  async function patch(body: Record<string, unknown>) {
    await adminFetch(`/api/custom-orders/${request.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    await onUpdated()
  }

  return (
    <li className="rounded-xl border border-border bg-background p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-medium text-foreground">{request.customerName}</p>
          <p className="text-xs text-texto-suave">{request.customerPhone}{request.customerEmail ? ` · ${request.customerEmail}` : ''}</p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant={STATUS_BADGE[request.status]}>{CUSTOM_ORDER_STATUS_LABELS[request.status]}</Badge>
          <span className="text-xs text-texto-suave">{formatDate(request.createdAt)}</span>
        </div>
      </div>

      <div className="mt-3 grid gap-x-6 gap-y-1.5 sm:grid-cols-2">
        <DetailRow label="Recipiente" value={CUSTOM_ORDER_CONTAINER_LABELS[request.containerType]} />
        <DetailRow label="Tamanho" value={CUSTOM_ORDER_SIZE_LABELS[request.size]} />
        {request.occasion && <DetailRow label="Ocasião" value={CUSTOM_ORDER_OCCASION_LABELS[request.occasion]} />}
        {request.budgetRange && <DetailRow label="Orçamento do cliente" value={CUSTOM_ORDER_BUDGET_LABELS[request.budgetRange]} />}
        {request.desiredDate && <DetailRow label="Data desejada" value={formatDate(request.desiredDate)} />}
        {request.ribbon && <DetailRow label="Fita/laço" value={request.ribbon} />}
      </div>

      {request.colorPalette.length > 0 && (
        <p className="mt-2 text-sm"><span className="text-texto-suave">Cores: </span>
          {request.colorPalette.map((c) => CUSTOM_ORDER_COLOR_PALETTE_LABELS[c]).join(', ')}
        </p>
      )}
      {request.flowerPreferences.length > 0 && (
        <p className="mt-1 text-sm"><span className="text-texto-suave">Flores: </span>
          {request.flowerPreferences.map((f) => CUSTOM_ORDER_FLOWER_PREFERENCE_LABELS[f]).join(', ')}
        </p>
      )}
      {request.cardMessage && (
        <p className="mt-1 text-sm"><span className="text-texto-suave">Cartão: </span>&ldquo;{request.cardMessage}&rdquo;</p>
      )}
      {request.notes && (
        <p className="mt-1 text-sm"><span className="text-texto-suave">Observações: </span>{request.notes}</p>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-3">
        {request.status === 'pending' && (
          <QuoteForm onQuote={(cents) => patch({ status: 'quoted', quotedPrice: cents })} />
        )}
        {request.status === 'quoted' && (
          <>
            <span className="text-sm font-semibold text-vinho">
              Orçado: {formatCurrency(request.quotedPrice ?? 0)}
            </span>
            <button
              type="button"
              onClick={() => patch({ status: 'approved' })}
              className="inline-flex items-center gap-1 rounded-md p-1.5 text-green-600 hover:bg-green-50"
              aria-label="Aprovar solicitação"
            >
              <Check className="size-4" /> Aprovar
            </button>
            <button
              type="button"
              onClick={() => patch({ status: 'rejected' })}
              className="inline-flex items-center gap-1 rounded-md p-1.5 text-texto-suave hover:bg-destructive/10 hover:text-destructive"
              aria-label="Recusar solicitação"
            >
              <X className="size-4" /> Recusar
            </button>
          </>
        )}
        {request.status === 'approved' && (
          <span className="text-sm font-semibold text-green-700">
            Aprovado · {formatCurrency(request.quotedPrice ?? 0)} — finalize a venda no PDV ou em Pedidos.
          </span>
        )}
      </div>
    </li>
  )
}

function CustomOrdersTab({ status }: { status?: CustomOrderStatus }) {
  const [page, setPage] = useState(1)
  const endpoint = status ? `/api/custom-orders?status=${status}` : '/api/custom-orders'
  const { data, mutate } = useSWR<PaginatedRequests>(
    `${endpoint}${status ? '&' : '?'}page=${page}&limit=${PAGE_SIZE}`,
    fetcher,
    { keepPreviousData: true },
  )
  const requests = data?.requests ?? []
  const pages = data?.pages ?? 1
  const total = data?.total ?? 0

  return (
    <div className="space-y-4">
      <p className="text-sm text-texto-suave">{total} solicitaç{total === 1 ? 'ão' : 'ões'}</p>

      {requests.length === 0 ? (
        <EmptyState
          icon={Gift}
          title="Nada por aqui"
          description="Solicitações de pedido personalizado enviadas pelo site aparecem nesta lista."
        />
      ) : (
        <ul className="space-y-3">
          {requests.map((request) => (
            <CustomOrderRow key={request.id} request={request} onUpdated={() => mutate()} />
          ))}
        </ul>
      )}

      <AdminPagination page={page} pages={pages} onPageChange={setPage} />
    </div>
  )
}

const TABS: { value: CustomOrderStatus | 'all'; label: string }[] = [
  { value: 'pending', label: 'Aguardando' },
  { value: 'quoted', label: 'Orçados' },
  { value: 'approved', label: 'Aprovados' },
  { value: 'rejected', label: 'Recusados' },
  { value: 'all', label: 'Todos' },
]

export function CustomOrdersManager() {
  const [tab, setTab] = useState<CustomOrderStatus | 'all'>('pending')

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-heading text-3xl text-bordo">Pedidos personalizados</h1>
        <p className="text-texto-suave">
          Cestas e arranjos que o cliente montou no configurador do site. Envie o orçamento e confirme.
        </p>
      </header>

      <div className="flex flex-wrap gap-1 rounded-lg border border-border bg-creme/40 p-1 w-fit">
        {TABS.map((t) => (
          <button
            key={t.value}
            type="button"
            onClick={() => setTab(t.value)}
            className={`rounded-md px-4 py-1.5 text-sm font-medium transition-colors ${
              tab === t.value
                ? 'bg-background text-foreground shadow-sm'
                : 'text-texto-suave hover:text-foreground'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <CustomOrdersTab key={tab} status={tab === 'all' ? undefined : tab} />
    </div>
  )
}
