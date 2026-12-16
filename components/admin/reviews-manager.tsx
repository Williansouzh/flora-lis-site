'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import useSWR from 'swr'
import { Check, Star, Trash2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { AdminPagination } from '@/components/admin/admin-pagination'
import { formatDate } from '@/lib/utils/format'
import type { Review } from '@/types/review'
import { EmptyState } from '@/components/admin/empty-state'
import { adminFetch } from '@/lib/api/admin-fetch'

const fetcher = (url: string) => adminFetch(url).then((r) => r.json())
const PAGE_SIZE = 20

/**
 * Traduz `productId` para o nome do produto.
 *
 * A tela mostrava "Produto ID: 6a3e8bec34c3..." — um identificador de banco
 * que não diz nada para quem modera a avaliação e ainda expõe detalhe interno.
 * O schema de Review guarda só o id, então o nome vem do catálogo aqui.
 */
function useProductNames(): Record<string, string> {
  const { data } = useSWR<{ products: { id: string; name: string }[] }>(
    '/api/products',
    fetcher,
  )
  return Object.fromEntries((data?.products ?? []).map((p) => [p.id, p.name]))
}

interface PaginatedReviews { reviews: Review[]; total: number; pages: number }

function StarsSmall({ rating }: { rating: number }) {
  const tr = useTranslations('admin.reviews')
  return (
    <span className="flex gap-0.5">
      {[1, 2, 3, 4, 5].map((s) => (
        <Star
          key={s}
          className={`size-3.5 ${s <= rating ? 'fill-dourado text-dourado' : 'text-border'}`}
        />
      ))}
    </span>
  )
}

function ReviewsTab({
  endpoint,
  label,
  canApprove,
}: {
  endpoint: string
  label: string
  canApprove: boolean
}) {
  const tr = useTranslations('admin.reviews')
  const [page, setPage] = useState(1)
  const { data, mutate } = useSWR<PaginatedReviews>(
    `${endpoint}?page=${page}&limit=${PAGE_SIZE}`,
    fetcher,
    { keepPreviousData: true },
  )
  const reviews = data?.reviews ?? []
  const pages = data?.pages ?? 1
  const total = data?.total ?? 0
  const productNames = useProductNames()

  async function approve(id: string) {
    await adminFetch(`/api/reviews/${id}`, { method: 'PATCH' })
    await mutate()
  }

  async function reject(id: string) {
    if (!confirm(tr('removeConfirm'))) return
    await adminFetch(`/api/reviews/${id}`, { method: 'DELETE' })
    await mutate()
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-texto-suave">{total} avaliação{total !== 1 ? 'ões' : ''}</p>

      {reviews.length === 0 ? (
        <EmptyState
          icon={Star}
          title={canApprove ? 'Nada para moderar' : tr('emptyApproved')}
          description={
            canApprove
              ? tr('emptyPending')
              : tr('emptyApprovedHint')
          }
        />
      ) : (
        <ul className="space-y-3">
          {reviews.map((r) => (
            <li
              key={r.id}
              className="flex items-start gap-4 rounded-xl border border-border bg-background p-4"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium text-foreground">{r.customerName}</span>
                  <StarsSmall rating={r.rating} />
                  <Badge variant={r.isApproved ? 'rosa' : 'esgotado'}>
                    {r.isApproved ? 'Aprovada' : 'Pendente'}
                  </Badge>
                  <span className="text-xs text-texto-suave">{formatDate(r.createdAt)}</span>
                </div>
                {r.text && (
                  <p className="mt-1 text-sm text-foreground line-clamp-3">{r.text}</p>
                )}
                <p className="mt-1 text-xs text-texto-suave">
                  {productNames[r.productId] ?? 'Produto removido'}
                </p>
              </div>
              <div className="flex shrink-0 gap-1">
                {canApprove && (
                  <button
                    type="button"
                    onClick={() => void approve(r.id)}
                    aria-label={tr('approve')}
                    className="inline-flex size-10 items-center justify-center rounded-md text-green-600 hover:bg-green-50"
                  >
                    <Check className="size-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void reject(r.id)}
                  aria-label={tr('remove')}
                  className="inline-flex size-10 items-center justify-center rounded-md text-texto-suave hover:bg-destructive/10 hover:text-destructive"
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

export function ReviewsManager() {
  const tr = useTranslations('admin.reviews')
  const [tab, setTab] = useState<'pending' | 'approved'>('pending')

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-heading text-3xl text-bordo">{tr('title')}</h1>
        <p className="text-texto-suave">{tr('description')}</p>
      </header>

      <div className="flex gap-1 rounded-lg border border-border bg-creme/40 p-1 w-fit">
        {(['pending', 'approved'] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`inline-flex min-h-10 items-center rounded-md px-4 text-sm font-medium transition-colors sm:min-h-0 sm:py-1.5 ${
              tab === t
                ? 'bg-background text-foreground shadow-sm'
                : 'text-texto-suave hover:text-foreground'
            }`}
          >
            {t === 'pending' ? tr('pending') : tr('approved')}
          </button>
        ))}
      </div>

      {tab === 'pending' ? (
        <ReviewsTab
          key="pending"
          endpoint="/api/reviews/pending"
          label={tr('pending')}
          canApprove
        />
      ) : (
        <ReviewsTab
          key="approved"
          endpoint="/api/reviews/approved"
          label={tr('approved')}
          canApprove={false}
        />
      )}
    </div>
  )
}
