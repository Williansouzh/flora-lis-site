'use client'

import { useState, useSyncExternalStore } from 'react'
import { Download, SearchX, ShoppingBag } from 'lucide-react'
import { cn } from '@/lib/utils'
import { AdminPagination } from '@/components/admin/admin-pagination'
import { EmptyState } from '@/components/admin/empty-state'
import { plural } from '@/lib/utils/format'
import type { PaginatedOrders } from '@/lib/repositories/order.repository.api'
import { OrderFilters } from './orders/order-filters'
import { OrderItem } from './orders/order-item'
import { PAGE_SIZE, useOrdersList } from './orders/use-orders-list'
import { readView, subscribeView, type ViewMode } from './orders/view-mode'

/**
 * Container da tela de pedidos. Estado/regras vivem em `orders/use-orders-list`;
 * a apresentação fica em `orders/` (toolbar, item, detalhe, alertas).
 */
export function OrdersManager({ initial }: { initial: PaginatedOrders }) {
  const list = useOrdersList(initial)
  const [expanded, setExpanded] = useState<string | null>(null)

  // Modo card/lista (external store em `orders/view-mode`).
  const view = useSyncExternalStore<ViewMode>(
    subscribeView,
    readView,
    () => 'card',
  )

  const rangeStart = list.total === 0 ? 0 : (list.page - 1) * PAGE_SIZE + 1
  const rangeEnd = Math.min(list.page * PAGE_SIZE, list.total)

  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <a href="/api/admin/exports/orders" className="inline-flex min-h-10 items-center gap-2 rounded-md border border-border px-3 text-sm font-semibold hover:bg-creme"><Download className="size-4" /> Exportar pedidos CSV</a>
      </div>
      <header>
        <h1 className="font-heading text-3xl text-bordo">Pedidos</h1>
        <p className="text-texto-suave">
          {list.total === 0
            ? 'Nenhum pedido.'
            : `Mostrando ${rangeStart}–${rangeEnd} de ${plural(list.total, 'pedido')}.`}
        </p>
      </header>

      {list.statusError && (
        <p role="alert" className="border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {list.statusError}
        </p>
      )}

      <OrderFilters
        search={list.search}
        onSearch={list.setSearch}
        statusFilter={list.statusFilter}
        onStatusFilter={list.changeStatusFilter}
        minReais={list.minReais}
        onMinReais={list.setMinReais}
        maxReais={list.maxReais}
        onMaxReais={list.setMaxReais}
        view={view}
      />

      {list.orders.length === 0 ? (
        /*
         * Dois vazios diferentes: "a loja ainda não vendeu" é um fato sem ação
         * possível aqui; "o filtro não achou nada" tem uma saída óbvia, e
         * tratar os dois com a mesma frase deixa o lojista sem saber qual é.
         */
        list.total === 0 ? (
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
        <ul
          className={cn(
            view === 'card'
              ? 'grid gap-4 lg:grid-cols-2 2xl:grid-cols-3'
              : 'flex flex-col divide-y divide-border border border-border',
          )}
        >
          {list.orders.map((order) => (
            <OrderItem
              key={order.id}
              order={order}
              view={view}
              expanded={expanded === order.id}
              onToggle={() =>
                setExpanded(expanded === order.id ? null : order.id)
              }
              onUpdateStatus={list.updateStatus}
              onChanged={list.refresh}
              productImages={list.productImages}
            />
          ))}
        </ul>
      )}

      <AdminPagination page={list.page} pages={list.pages} onPageChange={list.setPage} />
    </div>
  )
}
