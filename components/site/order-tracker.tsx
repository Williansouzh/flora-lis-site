'use client'

import { useCallback, useState } from 'react'

import {
  CalendarDays,
  Camera,
  Check,
  Clock,
  FileText,
  Flower2,
  Gift,
  MapPin,
  MessageCircle,
  Store,
  Truck,
  XCircle,
} from 'lucide-react'
import { LocaleLink } from '@/components/i18n/locale-link'

import { formatCurrency, formatDate, formatDateTime } from '@/lib/utils/format'
import { interpolate } from '@/lib/i18n/interpolate'
import { Button } from '@/components/ui/button'
import type { Labels } from '@/lib/i18n/server-labels'
import type { TrackerKey } from '@/lib/i18n/tracker-labels'
import type { DeliveryTimeWindow, Order, OrderStatus } from '@/types/order'
import { realtimeBaseUrl, useRealtime } from '@/lib/realtime/use-realtime'
import { BouquetApprovalCard } from './bouquet-approval-card'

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
  em_preparo: Flower2,
  em_entrega: Truck,
  entregue: Gift,
  cancelado: XCircle,
}

/** Sufixo das chaves `headline*`/`text*` de cada status. */
const STATUS_KEY: Record<OrderStatus, string> = {
  pendente: 'Pendente',
  confirmado: 'Confirmado',
  em_preparo: 'EmPreparo',
  em_entrega: 'EmEntrega',
  entregue: 'Entregue',
  cancelado: 'Cancelado',
}

/** A foto ainda interessa ao cliente enquanto o buquê não saiu da loja. */
const PREVIEW_VISIBLE = new Set<OrderStatus>(['confirmado', 'em_preparo'])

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
  labels: Labels<TrackerKey>
  realtimeTicket?: string | null
}) {
  const [currentOrder, setCurrentOrder] = useState(initialOrder)
  const onRealtime = useCallback((event: { aggregateId: string }) => {
    if (event.aggregateId !== initialOrder.id) return
    void fetch(`/api/orders/${encodeURIComponent(initialOrder.id)}?token=${encodeURIComponent(initialOrder.accessToken ?? '')}`, { cache: 'no-store' })
      .then((response) => response.ok ? response.json() as Promise<{ order?: Order }> : null)
      .then((body) => { if (body?.order) setCurrentOrder({ ...body.order, accessToken: body.order.accessToken ?? initialOrder.accessToken }) })
  }, [initialOrder])
  const endpoint = realtimeTicket
    ? `${realtimeBaseUrl()}?ticket=${encodeURIComponent(realtimeTicket)}`
    : undefined
  useRealtime(onRealtime, endpoint)
  // A resposta do comprador volta com o pedido atualizado, mas sem o token —
  // que continua sendo o da página.
  const onDecided = useCallback((updated: Order) => {
    setCurrentOrder((previous) => ({ ...updated, accessToken: updated.accessToken ?? previous.accessToken }))
  }, [])

  const order = currentOrder
  const isCancelled = order.status === 'cancelado'
  const currentIndex = isCancelled ? -1 : STATUS_ORDER.indexOf(order.status)
  const shortId = order.id.slice(-6).toUpperCase()
  const preview = order.bouquetPreviews?.at(-1)
  const showPreview =
    preview &&
    preview.photoUrl &&
    preview.state !== 'replaced' &&
    (PREVIEW_VISIBLE.has(order.status) || preview.state === 'awaiting')
  const awaitingApproval = showPreview && preview.state === 'awaiting'
  const StatusIcon = awaitingApproval ? Camera : STATUS_ICONS[order.status]
  const progress = isCancelled ? 0 : currentIndex / (STATUS_ORDER.length - 1)

  // Número da própria loja (multi-tenant). Sem número configurado, o botão
  // de WhatsApp não é exibido — evita apontar para a loja errada.
  const whatsappDigits = whatsappNumber?.replace(/\D/g, '') || ''
  const whatsappUrl = whatsappDigits
    ? `https://wa.me/${whatsappDigits}?text=${encodeURIComponent(
        interpolate(labels.whatsappText, { id: shortId }),
      )}`
    : null

  // Com a foto esperando resposta, o topo chama para o cartão logo abaixo em vez
  // de repetir o título dele ou dizer que o buquê ainda está sendo feito.
  const headline = awaitingApproval
    ? labels.headlineAwaiting
    : labels[`headline${STATUS_KEY[order.status]}` as TrackerKey]
  const description = awaitingApproval
    ? labels.textAwaiting
    : labels[`text${STATUS_KEY[order.status]}` as TrackerKey]

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:py-12">
      {/* Cabeçalho: onde o pedido está agora, em uma frase. */}
      <header className="relative overflow-hidden rounded-2xl border border-border bg-creme/60 px-4 py-6 sm:px-8 sm:py-8">
        <div className="relative flex items-start gap-4">
          <div
            className={`flex size-12 shrink-0 items-center justify-center rounded-full ${
              isCancelled ? 'bg-destructive/10 text-destructive' : 'bg-vinho text-white status-pulse'
            }`}
          >
            <StatusIcon className="size-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium uppercase tracking-[0.14em] text-texto-suave">
              {labels.eyebrow} · {interpolate(labels.orderNumber, { id: shortId })}
            </p>
            <h1 className="mt-1 font-serif text-2xl leading-tight text-vinho sm:text-3xl">
              {headline}
            </h1>
            <p className="mt-1.5 text-sm text-texto-suave">{description}</p>
            <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-texto-suave">
              <span>{interpolate(labels.placedAt, { date: formatDateTime(order.createdAt) })}</span>
              {order.deliveryDate && (
                <span className="inline-flex items-center gap-1 font-medium text-foreground">
                  <CalendarDays className="size-3.5" />
                  {formatDate(order.deliveryDate)}
                  {order.deliveryTimeWindow && <> · {deliveryWindowLabels[order.deliveryTimeWindow]}</>}
                </span>
              )}
            </p>
          </div>
        </div>

        {/* Progresso: uma linha, cinco marcos. */}
        {!isCancelled && (
          <div className="relative mt-6 sm:mt-8">
            <div aria-hidden className="absolute left-[10%] right-[10%] top-4 hidden h-0.5 bg-border sm:block">
              <div
                className="h-full bg-vinho transition-[width] duration-700"
                style={{ width: `${progress * 100}%` }}
              />
            </div>
            <div aria-hidden className="absolute bottom-4 left-4 top-4 w-0.5 bg-border sm:hidden">
              <div
                className="w-full bg-vinho transition-[height] duration-700"
                style={{ height: `${progress * 100}%` }}
              />
            </div>
            <ol className="relative flex flex-col gap-4 sm:grid sm:grid-cols-5 sm:gap-0" aria-label={labels.eyebrow}>
              {STATUS_ORDER.map((status, index) => {
                const done = index < currentIndex
                const active = index === currentIndex
                const Icon = STATUS_ICONS[status]
                return (
                  <li
                    key={status}
                    className="relative flex flex-row items-center gap-3 text-left sm:flex-col sm:gap-2 sm:text-center"
                    aria-current={active ? 'step' : undefined}
                  >
                    <span
                      className={`flex size-8 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
                        done
                          ? 'border-vinho bg-vinho text-white'
                          : active
                            ? 'border-vinho bg-background text-vinho'
                            : 'border-border bg-background text-texto-suave'
                      }`}
                    >
                      {done ? <Check className="size-4" /> : <Icon className="size-4" />}
                    </span>
                    <span
                      className={`text-sm leading-tight sm:text-xs ${
                        done || active ? 'font-medium text-foreground' : 'text-texto-suave'
                      }`}
                    >
                      {statusLabels[status]}
                    </span>
                  </li>
                )
              })}
            </ol>
          </div>
        )}
      </header>

      {showPreview && preview && (
        <div className="mt-6">
          <BouquetApprovalCard order={order} preview={preview} labels={labels} onDecided={onDecided} />
        </div>
      )}

      <div className="mt-6 grid gap-6 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        {/* Itens e valores */}
        <section className="rounded-2xl border border-border bg-background">
          <h2 className="border-b border-border px-5 py-4 font-heading text-lg text-foreground">
            {labels.details}
          </h2>
          <ul className="divide-y divide-border px-5" aria-label={labels.items}>
            {order.items.map((item, i) => (
              <li key={i} className="flex items-start justify-between gap-3 py-3 text-sm">
                <span className="text-foreground">
                  <span className="font-medium tabular-nums">{item.quantity}×</span> {item.name}
                  {item.variantLabel ? <span className="text-texto-suave"> · {item.variantLabel}</span> : null}
                </span>
                <span className="shrink-0 tabular-nums text-texto-suave">
                  {formatCurrency(item.unitPrice * item.quantity)}
                </span>
              </li>
            ))}
          </ul>
          <dl className="space-y-1.5 border-t border-border px-5 py-4 text-sm">
            {order.discount > 0 && (
              <div className="flex justify-between text-texto-suave">
                <dt>{labels.discount}</dt>
                <dd className="tabular-nums">-{formatCurrency(order.discount)}</dd>
              </div>
            )}
            {(order.deliveryFee ?? 0) > 0 && (
              <div className="flex justify-between text-texto-suave">
                <dt>{labels.delivery}</dt>
                <dd className="tabular-nums">{formatCurrency(order.deliveryFee!)}</dd>
              </div>
            )}
            <div className="flex justify-between pt-1 text-base font-medium text-foreground">
              <dt>{labels.total}</dt>
              <dd className="tabular-nums">{formatCurrency(order.total)}</dd>
            </div>
          </dl>
        </section>

        <div className="space-y-6">
          {(order.address || order.pickupPoint) && (
            <section className="rounded-2xl border border-border bg-background p-5 text-sm">
              {order.address ? (
                <>
                  <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-caps-tight text-texto-suave">
                    <MapPin className="size-3.5" /> {labels.deliveryAddress}
                  </p>
                  <p className="mt-2 font-medium text-foreground">
                    {interpolate(labels.recipient, { name: order.address.recipientName })}
                  </p>
                  <p className="mt-0.5 text-texto-suave">
                    {order.address.street}, {order.address.number}
                    {order.address.complement ? ` — ${order.address.complement}` : ''}
                    <br />
                    {order.address.neighborhood} · {order.address.city}/{order.address.state}
                  </p>
                </>
              ) : order.pickupPoint ? (
                <>
                  <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-caps-tight text-texto-suave">
                    <Store className="size-3.5" /> {labels.pickupAt}
                  </p>
                  <p className="mt-2 font-medium text-foreground">{order.pickupPoint.name}</p>
                  <p className="mt-0.5 text-texto-suave">{order.pickupPoint.address}</p>
                </>
              ) : null}
              {order.shipping?.provider === 'melhor_envio' && (
                <div className="mt-4 border-t border-border pt-3">
                  <p className="flex items-start gap-1.5 break-words text-xs font-medium uppercase tracking-caps-tight text-texto-suave">
                    <Truck className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                    <span className="min-w-0 break-words">
                      {interpolate(labels.shippingVia, { carrier: order.shipping.carrier, service: order.shipping.serviceName })}
                    </span>
                  </p>
                  <p className="mt-1.5 text-texto-suave">
                    {labels.shippingTracking}:{' '}
                    <span className="select-all break-all font-mono text-base font-medium text-foreground sm:text-sm">
                      {order.shipping.trackingCode || labels.shippingTrackingPending}
                    </span>
                  </p>
                </div>
              )}
            </section>
          )}

          {order.giftCard?.message && (
            <section className="rounded-2xl border border-dourado/40 bg-creme/50 p-5 text-sm">
              <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-caps-tight text-texto-suave">
                <Gift className="size-3.5" /> {labels.giftCard}
              </p>
              <p className="mt-2 font-serif text-base italic text-foreground">“{order.giftCard.message}”</p>
            </section>
          )}

          {order.fiscal && order.fiscal.status !== 'nao_fiscal' && (
            <section className="rounded-2xl border border-border bg-background p-5 text-sm">
              <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-caps-tight text-texto-suave">
                <FileText className="size-3.5" /> {labels.fiscalTitle}
              </p>
              <p className="mt-2 text-texto-suave">
                {order.fiscal.status === 'autorizada'
                  ? interpolate(labels.fiscalAuthorized, {
                      doc: order.fiscal.docType === 'nfce' ? 'NFC-e' : 'NF-e',
                    }) + (order.fiscal.numero ? ` · nº ${order.fiscal.numero}` : '')
                  : order.fiscal.status === 'rejeitada'
                    ? labels.fiscalRejected
                    : labels.fiscalProcessing}
              </p>
              {order.fiscal.danfeUrl && (
                <a
                  href={order.fiscal.danfeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-3 inline-flex min-h-11 items-center rounded-lg border border-vinho px-4 text-sm font-semibold text-vinho"
                >
                  {labels.downloadDanfe}
                </a>
              )}
            </section>
          )}
        </div>
      </div>

      <div className="mt-8 flex flex-col gap-3 pb-[env(safe-area-inset-bottom)] sm:flex-row">
        {whatsappUrl && (
          <Button asChild size="lg" className="h-12 sm:h-9 sm:flex-1">
            <a href={whatsappUrl} target="_blank" rel="noopener noreferrer">
              <MessageCircle className="size-5" />
              {labels.whatsapp}
            </a>
          </Button>
        )}
        <Button asChild variant="ghost" size="lg" className="h-12 sm:h-9 sm:flex-1">
          <LocaleLink href="/produtos">{labels.continue}</LocaleLink>
        </Button>
      </div>
    </div>
  )
}
