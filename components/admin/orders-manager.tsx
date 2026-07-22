'use client'

import { useEffect, useState } from 'react'
import useSWR from 'swr'
import { Search, SearchX, ShoppingBag } from 'lucide-react'
import { NativeSelect } from '@/components/ui/select'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { AdminPagination } from '@/components/admin/admin-pagination'
import { formatCurrency, formatDateTime, plural } from '@/lib/utils/format'
import type { PaginatedOrders } from '@/lib/repositories/order.repository.api'
import {
  ORDER_STATUS_LABELS,
  ORDER_STATUSES,
  type OrderStatus,
} from '@/types/order'
import { EmptyState } from '@/components/admin/empty-state'

const fetcher = (url: string) => fetch(url).then((r) => r.json())

const PAGE_SIZE = 20

/*
 * Cor por status, e não por estética. O lojista escaneia esta lista dezenas de
 * vezes por dia: o que exige AÇÃO dele (pendente, em preparo) puxa atenção; o
 * que já terminou (entregue) recua; cancelado usa o tom de erro.
 */
const STATUS_VARIANT: Record<
  OrderStatus,
  'rosa' | 'dourado' | 'vinho' | 'neutral' | 'esgotado' | 'sucesso' | 'alerta' | 'perigo'
> = {
  pendente: 'alerta',
  confirmado: 'rosa',
  em_preparo: 'vinho',
  em_entrega: 'dourado',
  entregue: 'sucesso',
  cancelado: 'perigo',
}

export function OrdersManager({ initial }: { initial: PaginatedOrders }) {
  const [page, setPage] = useState(1)
  const [statusFilter, setStatusFilter] = useState<OrderStatus | 'todos'>('todos')
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [expanded, setExpanded] = useState<string | null>(null)

  // Debounce da busca — volta para a página 1 a cada novo termo.
  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(search)
      setPage(1)
    }, 300)
    return () => clearTimeout(t)
  }, [search])

  const params = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) })
  if (statusFilter !== 'todos') params.set('status', statusFilter)
  if (debouncedSearch.trim()) params.set('search', debouncedSearch.trim())
  const key = `/api/orders?${params.toString()}`

  const { data, mutate } = useSWR<PaginatedOrders>(key, fetcher, {
    fallbackData: initial,
    keepPreviousData: true,
  })

  const orders = data?.orders ?? []
  const total = data?.total ?? 0
  const pages = data?.pages ?? 1

  function changeStatus(value: OrderStatus | 'todos') {
    setStatusFilter(value)
    setPage(1)
  }

  async function updateStatus(id: string, status: OrderStatus) {
    await fetch(`/api/orders/${id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    })
    await mutate()
  }

  const rangeStart = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1
  const rangeEnd = Math.min(page * PAGE_SIZE, total)

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-heading text-3xl text-bordo">Pedidos</h1>
        <p className="text-texto-suave">
          {total === 0
            ? 'Nenhum pedido.'
            : `Mostrando ${rangeStart}–${rangeEnd} de ${plural(total, 'pedido')}.`}
        </p>
      </header>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-48">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-texto-suave" />
          <Input
            aria-label="Buscar por cliente"
            placeholder="Buscar por cliente ou telefone…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <NativeSelect
          aria-label="Filtrar por status"
          value={statusFilter}
          onChange={(e) => changeStatus(e.target.value as OrderStatus | 'todos')}
          className="w-48"
        >
          <option value="todos">Todos os status</option>
          {ORDER_STATUSES.map((s) => (
            <option key={s} value={s}>
              {ORDER_STATUS_LABELS[s]}
            </option>
          ))}
        </NativeSelect>
      </div>

      {orders.length === 0 ? (
        /*
         * Dois vazios diferentes: "a loja ainda não vendeu" é um fato sem ação
         * possível aqui; "o filtro não achou nada" tem uma saída óbvia, e
         * tratar os dois com a mesma frase deixa o lojista sem saber qual é.
         */
        total === 0 ? (
          <EmptyState
            icon={ShoppingBag}
            title="Nenhum pedido ainda"
            description="Quando alguém comprar na sua loja, o pedido aparece aqui com os itens, o endereço e o status da entrega."
          />
        ) : (
          <EmptyState
            icon={SearchX}
            title="Nenhum pedido com esse filtro"
            description="Tente outro status ou limpe a busca para ver todos os pedidos."
          />
        )
      ) : (
        <div className="space-y-3">
          {orders.map((order) => (
            <div
              key={order.id}
              className="rounded-xl border border-border bg-background"
            >
              <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
                <button
                  type="button"
                  onClick={() =>
                    setExpanded(expanded === order.id ? null : order.id)
                  }
                  className="text-left"
                >
                  <p className="font-medium text-foreground">
                    {order.customerName}
                  </p>
                  <p className="text-sm text-texto-suave">
                    {formatDateTime(order.createdAt)} ·{' '}
                    {plural(order.items.length, 'item', 'itens')}
                  </p>
                </button>

                <div className="flex items-center gap-4">
                  <Badge variant={STATUS_VARIANT[order.status]}>
                    {ORDER_STATUS_LABELS[order.status]}
                  </Badge>
                  <span className="font-medium text-bordo">
                    {formatCurrency(order.total)}
                  </span>
                  <NativeSelect
                    aria-label="Atualizar status"
                    value={order.status}
                    onChange={(e) =>
                      updateStatus(order.id, e.target.value as OrderStatus)
                    }
                    className="w-40"
                  >
                    {ORDER_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {ORDER_STATUS_LABELS[s]}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
              </div>

              {expanded === order.id && (
                <div className="border-t border-border px-5 py-4 text-sm">
                  <div className="grid gap-4 md:grid-cols-2">
                    <div>
                      <p className="mb-1 font-medium text-foreground">Itens</p>
                      <ul className="space-y-1 text-texto-suave">
                        {order.items.map((item) => (
                          <li key={`${item.productId}:${item.variantLabel ?? ''}`}>
                            {item.quantity}× {item.name}
                            {item.variantLabel ? ` (${item.variantLabel})` : ''} —{' '}
                            {formatCurrency(item.unitPrice * item.quantity)}
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <p className="mb-1 font-medium text-foreground">
                        {order.deliveryMethod === 'retirada' ? 'Retirada' : 'Entrega'}
                      </p>
                      {order.deliveryMethod === 'retirada' && order.pickupPoint ? (
                        <address className="not-italic text-texto-suave">
                          {order.pickupPoint.name}
                          <br />
                          {order.pickupPoint.address}
                          <br />
                          Tel: {order.customerPhone}
                        </address>
                      ) : order.address ? (
                        <address className="not-italic text-texto-suave">
                          {order.address.recipientName}
                          <br />
                          {order.address.street}, {order.address.number}
                          {order.address.complement
                            ? ` — ${order.address.complement}`
                            : ''}
                          <br />
                          {order.address.neighborhood} · {order.address.city}/
                          {order.address.state}
                          <br />
                          CEP {order.address.zipCode}
                          <br />
                          Tel: {order.customerPhone}
                        </address>
                      ) : null}
                      {order.giftCard?.message && (
                        <p className="mt-2 rounded-md bg-creme/60 px-2 py-1.5 text-xs text-texto-suave">
                          🎁 Cartão: “{order.giftCard.message}”
                          {order.giftCard.to ? ` — para ${order.giftCard.to}` : ''}
                          {order.giftCard.from ? `, de ${order.giftCard.from}` : ''}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <AdminPagination page={page} pages={pages} onPageChange={setPage} />
    </div>
  )
}
