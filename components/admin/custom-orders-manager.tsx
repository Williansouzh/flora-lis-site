'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import useSWR from 'swr'
import { Check, Gift, X } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { AdminPagination } from '@/components/admin/admin-pagination'
import { EmptyState } from '@/components/admin/empty-state'
import { InputCurrency } from '@/components/ui/input-currency'
import { adminFetch } from '@/lib/api/admin-fetch'
import { formatCurrency, formatDate } from '@/lib/utils/format'
import {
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
  const t = useTranslations('admin.customOrders')
  const tl = useTranslations('customOrder')
  return (
    <div className="flex justify-between gap-3 text-sm">
      <span className="shrink-0 text-texto-suave">{label}</span>
      <span className="min-w-0 break-words text-right font-medium text-foreground">{value}</span>
    </div>
  )
}

function QuoteForm({ id, onQuote }: { id: string; onQuote: (cents: number) => Promise<void> }) {
  const t = useTranslations('admin.customOrders')
  const [cents, setCents] = useState<number | undefined>(undefined)
  const [saving, setSaving] = useState(false)
  const inputId = `quote-value-${id}`

  return (
    <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
      <label htmlFor={inputId} className="sr-only">{t('quote.amount')}</label>
      <InputCurrency
        id={inputId}
        value={cents}
        onChange={setCents}
        className="h-10 w-36 pl-9 text-base sm:text-sm"
      />
      <button
        type="button"
        disabled={!cents || saving}
        onClick={async () => {
          setSaving(true)
          await onQuote(cents ?? 0)
          setSaving(false)
        }}
        className="min-h-10 rounded-md bg-vinho px-4 py-2 text-sm font-semibold text-creme disabled:opacity-40 sm:text-xs"
      >
        {t('quote.send')}
      </button>
    </div>
  )
}

function CustomOrderRow({ request, onUpdated }: { request: CustomOrderRequest; onUpdated: () => Promise<unknown> }) {
  const t = useTranslations('admin.customOrders')
  const tl = useTranslations('customOrder')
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
        <div className="min-w-0">
          <p className="font-medium text-foreground">{request.customerName}</p>
          <p className="break-all text-xs text-texto-suave">{request.customerPhone}{request.customerEmail ? ` · ${request.customerEmail}` : ''}</p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant={STATUS_BADGE[request.status]}>{tl(`status.${request.status}`)}</Badge>
          <span className="text-xs text-texto-suave">{formatDate(request.createdAt)}</span>
        </div>
      </div>

      <div className="mt-3 grid gap-x-6 gap-y-1.5 sm:grid-cols-2">
        <DetailRow label={t('fields.container')} value={tl(`container.${request.containerType}`)} />
        <DetailRow label={t('fields.size')} value={tl(`size.${request.size}`)} />
        {request.occasion && <DetailRow label={t('fields.occasion')} value={tl(`occasion.${request.occasion}`)} />}
        {request.budgetRange && <DetailRow label={t('fields.budget')} value={tl(`budget.${request.budgetRange}`)} />}
        {request.desiredDate && <DetailRow label={t('fields.desiredDate')} value={formatDate(request.desiredDate)} />}
        {request.ribbon && <DetailRow label={t('fields.ribbon')} value={request.ribbon} />}
      </div>

      {request.colorPalette.length > 0 && (
        <p className="mt-2 text-sm"><span className="text-texto-suave">{t('fields.colors')} </span>
          {request.colorPalette.map((c) => tl(`colorPalette.${c}`)).join(', ')}
        </p>
      )}
      {request.flowerPreferences.length > 0 && (
        <p className="mt-1 text-sm"><span className="text-texto-suave">{t('fields.flowers')} </span>
          {request.flowerPreferences.map((f) => tl(`flowerPreference.${f}`)).join(', ')}
        </p>
      )}
      {request.cardMessage && (
        <p className="mt-1 text-sm"><span className="text-texto-suave">{t('fields.card')} </span>&ldquo;{request.cardMessage}&rdquo;</p>
      )}
      {request.notes && (
        <p className="mt-1 text-sm"><span className="text-texto-suave">{t('fields.notes')} </span>{request.notes}</p>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-3">
        {request.status === 'pending' && (
          <QuoteForm id={request.id} onQuote={(cents) => patch({ status: 'quoted', quotedPrice: cents })} />
        )}
        {request.status === 'quoted' && (
          <>
            <span className="text-sm font-semibold text-vinho">
              Orçado: {formatCurrency(request.quotedPrice ?? 0)}
            </span>
            <button
              type="button"
              onClick={() => patch({ status: 'approved' })}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-md border border-green-200 bg-green-50/60 px-3 text-sm font-medium text-green-700 hover:bg-green-100"
              aria-label={t('actions.approveConfirm')}
            >
              <Check className="size-4" /> {t('actions.approve')}
            </button>
            <button
              type="button"
              onClick={() => patch({ status: 'rejected' })}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-md border border-border px-3 text-sm font-medium text-texto-suave hover:bg-destructive/10 hover:text-destructive"
              aria-label={t('actions.rejectConfirm')}
            >
              <X className="size-4" /> {t('actions.reject')}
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
  const t = useTranslations('admin.customOrders')
  const tl = useTranslations('customOrder')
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
          title={t('empty.title')}
          description={t('empty.description')}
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
  const t = useTranslations('admin.customOrders')
  const tl = useTranslations('customOrder')
  const [tab, setTab] = useState<CustomOrderStatus | 'all'>('pending')

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-heading text-3xl text-bordo">{t('title')}</h1>
        <p className="text-texto-suave">
          {t('description')}
        </p>
      </header>

      <div className="flex w-full gap-1 overflow-x-auto rounded-lg border border-border bg-creme/40 p-1 sm:w-fit">
        {TABS.map((t) => (
          <button
            key={t.value}
            type="button"
            onClick={() => setTab(t.value)}
            className={`min-h-10 shrink-0 rounded-md px-4 py-2 text-sm font-medium transition-colors sm:min-h-0 sm:py-1.5 ${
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
