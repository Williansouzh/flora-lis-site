import { useCallback, useEffect, useState } from 'react'
import useSWR from 'swr'
import { adminFetch } from '@/lib/api/admin-fetch'
import type { PaginatedOrders } from '@/lib/repositories/order.repository.api'
import type { OrderStatus } from '@/types/order'
import { useRealtime, type RealtimeEvent } from '@/lib/realtime/use-realtime'

const fetcher = (url: string) => adminFetch(url).then((r) => r.json())

export const PAGE_SIZE = 20

/**
 * Estado da listagem de pedidos: filtros com debounce, chave do SWR e a
 * mutação de status. Separado do componente para a apresentação (cards,
 * toolbar, detalhes) não carregar regra nenhuma.
 */
export function useOrdersList(initial: PaginatedOrders) {
  const [page, setPage] = useState(1)
  const [statusFilter, setStatusFilter] = useState<OrderStatus | 'todos'>('todos')
  const [statusError, setStatusError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [minReais, setMinReais] = useState('')
  const [maxReais, setMaxReais] = useState('')
  const [priceRange, setPriceRange] = useState<{ min?: number; max?: number }>({})

  /*
   * Fotos dos itens. O pedido guarda um SNAPSHOT (nome e preço na hora da
   * compra) mas não a imagem, então ela vem do catálogo. Produto excluído
   * depois da venda simplesmente não tem foto — o nome no snapshot continua
   * correto, que é o que importa para separar o pedido.
   */
  const { data: catalog } = useSWR<{ products: { id: string; images: string[] }[] }>(
    '/api/products',
    fetcher,
  )
  const productImages = Object.fromEntries(
    (catalog?.products ?? []).map((p) => [p.id, p.images[0]]),
  ) as Record<string, string | undefined>

  // Debounce da busca — volta para a página 1 a cada novo termo.
  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(search)
      setPage(1)
    }, 300)
    return () => clearTimeout(t)
  }, [search])

  // Debounce da faixa de preço (reais no campo → centavos na query).
  useEffect(() => {
    const t = setTimeout(() => {
      const toCents = (v: string) => {
        const n = Number(v)
        return v.trim() && Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : undefined
      }
      setPriceRange({ min: toCents(minReais), max: toCents(maxReais) })
      setPage(1)
    }, 500)
    return () => clearTimeout(t)
  }, [minReais, maxReais])

  const params = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) })
  if (statusFilter !== 'todos') params.set('status', statusFilter)
  if (debouncedSearch.trim()) params.set('search', debouncedSearch.trim())
  if (priceRange.min != null) params.set('minTotal', String(priceRange.min))
  if (priceRange.max != null) params.set('maxTotal', String(priceRange.max))
  const key = `/api/orders?${params.toString()}`

  const { data, mutate } = useSWR<PaginatedOrders>(key, fetcher, {
    fallbackData: initial,
    keepPreviousData: true,
  })

  const onRealtimeEvent = useCallback((event: RealtimeEvent) => {
    if (event.type.startsWith('order.') || event.type.startsWith('payment.') || event.type.startsWith('fulfillment.') || event.type.startsWith('bouquet-preview.')) {
      void mutate()
    }
  }, [mutate])
  useRealtime(onRealtimeEvent)

  function changeStatusFilter(value: OrderStatus | 'todos') {
    setStatusFilter(value)
    setPage(1)
  }

  async function updateStatus(id: string, status: OrderStatus) {
    setStatusError(null)
    const response = await adminFetch(`/api/orders/${id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    })
    if (!response.ok) {
      const data = (await response.json().catch(() => null)) as {
        error?: string
      } | null
      setStatusError(
        data?.error ?? 'Não foi possível alterar o status do pedido.',
      )
    }
    await mutate()
  }

  return {
    orders: data?.orders ?? [],
    total: data?.total ?? 0,
    pages: data?.pages ?? 1,
    page,
    setPage,
    statusFilter,
    changeStatusFilter,
    statusError,
    search,
    setSearch,
    minReais,
    setMinReais,
    maxReais,
    setMaxReais,
    productImages,
    updateStatus,
    /** Revalida a página após uma mutação (devolução/substituição). */
    refresh: () => mutate(),
  }
}
