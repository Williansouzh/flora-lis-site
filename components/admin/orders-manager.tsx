'use client'

import { useState } from 'react'
import useSWR from 'swr'
import { NativeSelect } from '@/components/ui/select'
import { Badge } from '@/components/ui/badge'
import { formatCurrency, formatDateTime } from '@/lib/utils/format'
import {
  ORDER_STATUS_LABELS,
  ORDER_STATUSES,
  type Order,
  type OrderStatus,
} from '@/types/order'

const fetcher = (url: string) => fetch(url).then((r) => r.json())

const STATUS_VARIANT: Record<OrderStatus, 'rosa' | 'dourado' | 'vinho' | 'neutral' | 'esgotado'> = {
  pendente: 'dourado',
  confirmado: 'rosa',
  em_preparo: 'rosa',
  em_entrega: 'vinho',
  entregue: 'neutral',
  cancelado: 'esgotado',
}

export function OrdersManager({ initial }: { initial: Order[] }) {
  const { data, mutate } = useSWR<{ orders: Order[] }>('/api/orders', fetcher, {
    fallbackData: { orders: initial },
  })
  const orders = data?.orders ?? []
  const [expanded, setExpanded] = useState<string | null>(null)

  async function updateStatus(id: string, status: OrderStatus) {
    await fetch(`/api/orders/${id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    })
    await mutate()
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-heading text-3xl text-bordo">Pedidos</h1>
        <p className="text-texto-suave">{orders.length} pedido(s) no total.</p>
      </header>

      {orders.length === 0 ? (
        <p className="rounded-xl border border-border bg-background px-5 py-12 text-center text-texto-suave">
          Nenhum pedido recebido ainda.
        </p>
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
                    {formatDateTime(order.createdAt)} · {order.items.length}{' '}
                    item(ns)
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
                          <li key={item.productId}>
                            {item.quantity}× {item.name} —{' '}
                            {formatCurrency(item.unitPrice * item.quantity)}
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <p className="mb-1 font-medium text-foreground">Entrega</p>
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
                    </div>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
