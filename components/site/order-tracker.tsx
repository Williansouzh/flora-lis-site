'use client'

import { useCallback, useState } from 'react'

import {
  Check,
  Circle,
  Clock,
  MessageCircle,
  Package,
  Truck,
} from 'lucide-react'
import { LocaleLink } from '@/components/i18n/locale-link'

import { formatCurrency, formatDate, formatDateTime } from '@/lib/utils/format'
import { Button } from '@/components/ui/button'
import type { Labels } from '@/lib/i18n/server-labels'
import type { DeliveryTimeWindow, Order, OrderStatus } from '@/types/order'
import { realtimeBaseUrl, useRealtime } from '@/lib/realtime/use-realtime'

const STATUS_ORDER: OrderStatus[] = [
  'pendente',
  'confirmado',
  'em_preparo',
  'em_entrega',
  'entregue',
]

const STATUS_ICONS: Record<OrderStatus, typeof Check> = {
  pendente: Clock,
  confirmado: Check,
  em_preparo: Package,
  em_entrega: Truck,
  entregue: Check,
  cancelado: Circle,
}

const STATUS_DESCRIPTIONS: Record<OrderStatus, string> = {
  pendente: 'Aguardando confirmação de pagamento.',
  confirmado: 'Pagamento confirmado. Seu pedido está na fila!',
  em_preparo: 'Nossas floristas estão preparando seu arranjo com carinho.',
  em_entrega: 'Seu pedido saiu para entrega. Logo chegará!',
  entregue: 'Entregue com sucesso. Que as flores tragam alegria!',
  cancelado: 'Pedido cancelado. Entre em contato para esclarecimentos.',
}

export function OrderTracker({
  order: initialOrder,
  whatsappNumber,
  statusLabels,
  deliveryWindowLabels,
  labels,
  realtimeTicket,
}: {
  order: Order
  whatsappNumber?: string
  /* Resolvidos no servidor — ver `lib/i18n/server-labels`. */
  statusLabels: Labels<OrderStatus>
  deliveryWindowLabels: Labels<DeliveryTimeWindow>
  /** Idem: este é um client component e não pode chamar `useTranslations`. */
  labels: Labels<
    | 'discount'
    | 'delivery'
    | 'total'
    | 'deliveryDate'
    | 'deliveryAddress'
    | 'pickupAt'
    | 'continue'
  >
  realtimeTicket?: string | null
}) {
  const [currentOrder, setCurrentOrder] = useState(initialOrder)
  const onRealtime = useCallback((event: { aggregateId: string }) => {
    if (event.aggregateId !== initialOrder.id) return
    void fetch(`/api/orders/${encodeURIComponent(initialOrder.id)}?token=${encodeURIComponent(initialOrder.accessToken ?? '')}`, { cache: 'no-store' })
      .then((response) => response.ok ? response.json() as Promise<{ order?: Order }> : null)
      .then((body) => { if (body?.order) setCurrentOrder(body.order) })
  }, [initialOrder])
  const endpoint = realtimeTicket
    ? `${realtimeBaseUrl()}?ticket=${encodeURIComponent(realtimeTicket)}`
    : undefined
  useRealtime(onRealtime, endpoint)
  const order = currentOrder
  const isCancelled = order.status === 'cancelado'
  const currentIndex = isCancelled ? -1 : STATUS_ORDER.indexOf(order.status)

  // Número da própria loja (multi-tenant). Sem número configurado, o botão
  // de WhatsApp não é exibido — evita apontar para a loja errada.
  const whatsappDigits = whatsappNumber?.replace(/\D/g, '') || ''
  const whatsappUrl = whatsappDigits
    ? `https://wa.me/${whatsappDigits}?text=${encodeURIComponent(
        `Olá! Quero saber sobre o pedido #${order.id.slice(-6).toUpperCase()}.`,
      )}`
    : null

  return (
    <div className="mx-auto max-w-2xl px-4 py-10">
      <div className="mb-8">
        <p className="text-sm text-texto-suave">
          Pedido #{order.id.slice(-6).toUpperCase()}
        </p>
        <h1 className="mt-1 font-serif text-3xl text-vinho">
          Acompanhar entrega
        </h1>
      </div>

      {order.fiscal && order.fiscal.status !== 'nao_fiscal' && (
        <div className="mt-5 rounded-xl border border-border bg-background p-5">
          <h2 className="font-heading text-lg text-foreground">
            Documento fiscal
          </h2>
          <p className="mt-1 text-sm text-texto-suave">
            {order.fiscal.status === 'autorizada'
              ? `${order.fiscal.docType === 'nfce' ? 'NFC-e' : 'NF-e'} autorizada${order.fiscal.numero ? ` · nº ${order.fiscal.numero}` : ''}.`
              : order.fiscal.status === 'rejeitada'
                ? 'A loja está revisando a emissão deste documento.'
                : 'Emissão em processamento.'}
          </p>
          {order.fiscal.danfeUrl && (
            <a
              href={order.fiscal.danfeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 inline-flex min-h-11 items-center rounded-lg border border-vinho px-4 text-sm font-semibold text-vinho"
            >
              Baixar DANFE
            </a>
          )}
        </div>
      )}

      {/* Timeline */}
      {!isCancelled ? (
        <ol className="relative mb-8 space-y-0">
          {STATUS_ORDER.map((status, index) => {
            const done = index < currentIndex
            const active = index === currentIndex
            const Icon = STATUS_ICONS[status]
            return (
              <li
                key={status}
                className="flex items-start gap-4 pb-6 last:pb-0"
              >
                <div className="relative flex flex-col items-center">
                  <div
                    className={`flex size-9 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
                      done || active
                        ? 'border-vinho bg-vinho text-white'
                        : 'border-border bg-background text-texto-suave'
                    } ${
                      // Pulso só no passo ATUAL — chama a atenção para "é aqui
                      // que seu pedido está agora" sem animar os já concluídos.
                      // `prefers-reduced-motion` zera a duração globalmente.
                      active ? 'status-pulse' : ''
                    }`}
                  >
                    <Icon className="size-4" />
                  </div>
                  {index < STATUS_ORDER.length - 1 && (
                    <div
                      className={`mt-1 w-0.5 flex-1 ${
                        done ? 'bg-vinho' : 'bg-border'
                      }`}
                      style={{ height: '2.5rem' }}
                    />
                  )}
                </div>
                <div className="pt-1">
                  <p
                    className={`font-medium ${
                      done || active ? 'text-foreground' : 'text-texto-suave'
                    }`}
                  >
                    {statusLabels[status]}
                  </p>
                  {active && (
                    <p className="mt-0.5 text-sm text-texto-suave">
                      {STATUS_DESCRIPTIONS[status]}
                    </p>
                  )}
                  {/*
                    Só o primeiro passo tem data real (`order.createdAt`): o
                    pedido não guarda um carimbo por status, então mostrar
                    horário nos demais seria inventar dado que não existe.
                  */}
                  {index === 0 && (done || active) && (
                    <p className="mt-0.5 text-xs text-texto-suave">
                      {formatDateTime(order.createdAt)}
                    </p>
                  )}
                </div>
              </li>
            )
          })}
        </ol>
      ) : (
        <div className="mb-8 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
          {STATUS_DESCRIPTIONS.cancelado}
        </div>
      )}

      {/* Detalhes do pedido */}
      <div className="rounded-xl border border-border bg-background divide-y divide-border">
        <div className="px-5 py-4">
          <h2 className="font-heading text-lg text-foreground">
            Detalhes do pedido
          </h2>
        </div>

        <ul className="divide-y divide-border px-5">
          {order.items.map((item, i) => (
            <li
              key={i}
              className="flex items-center justify-between py-3 text-sm"
            >
              <span className="text-foreground">
                {item.quantity}x {item.name}
                {item.variantLabel ? ` (${item.variantLabel})` : ''}
              </span>
              <span className="text-texto-suave">
                {formatCurrency(item.unitPrice * item.quantity)}
              </span>
            </li>
          ))}
        </ul>

        <div className="space-y-2 px-5 py-4 text-sm">
          {order.discount > 0 && (
            <div className="flex justify-between text-texto-suave">
              <span>{labels.discount}</span>
              <span>-{formatCurrency(order.discount)}</span>
            </div>
          )}
          {(order.deliveryFee ?? 0) > 0 && (
            <div className="flex justify-between text-texto-suave">
              <span>{labels.delivery}</span>
              <span>{formatCurrency(order.deliveryFee!)}</span>
            </div>
          )}
          <div className="flex justify-between font-medium text-foreground">
            <span>{labels.total}</span>
            <span>{formatCurrency(order.total)}</span>
          </div>
        </div>

        {order.deliveryDate && (
          <div className="px-5 py-4 text-sm">
            <p className="text-texto-suave">{labels.deliveryDate}</p>
            <p className="font-medium text-foreground">
              {formatDate(order.deliveryDate)}
              {order.deliveryTimeWindow && (
                <> — {deliveryWindowLabels[order.deliveryTimeWindow]}</>
              )}
            </p>
          </div>
        )}

        {order.address && (
          <div className="px-5 py-4 text-sm">
            <p className="text-texto-suave">{labels.deliveryAddress}</p>
            <p className="font-medium text-foreground">
              {order.address.street}, {order.address.number}
              {order.address.complement
                ? ` — ${order.address.complement}`
                : ''}{' '}
              · {order.address.neighborhood}, {order.address.city}/
              {order.address.state}
            </p>
            <p className="text-texto-suave">
              Para: {order.address.recipientName}
            </p>
          </div>
        )}

        {order.pickupPoint && (
          <div className="px-5 py-4 text-sm">
            <p className="text-texto-suave">{labels.pickupAt}</p>
            <p className="font-medium text-foreground">
              {order.pickupPoint.name}
            </p>
            <p className="text-texto-suave">{order.pickupPoint.address}</p>
          </div>
        )}
      </div>

      <div className="mt-6 flex flex-col gap-3">
        {whatsappUrl && (
          <Button asChild className="w-full">
            <a href={whatsappUrl} target="_blank" rel="noopener noreferrer">
              <MessageCircle className="size-5" />
              Falar com a loja no WhatsApp
            </a>
          </Button>
        )}
        <Button asChild variant="ghost" className="w-full">
          <LocaleLink href="/produtos">{labels.continue}</LocaleLink>
        </Button>
      </div>
    </div>
  )
}
