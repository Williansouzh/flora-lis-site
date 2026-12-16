import {
  CalendarClock,
  ChevronDown,
  ImageOff,
  MessageCircle,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { SmartImage } from '@/components/ui/smart-image'
import { formatCurrency, formatDateTime } from '@/lib/utils/format'
import type { PaginatedOrders } from '@/lib/repositories/order.repository.api'
import type { OrderStatus } from '@/types/order'
import {
  formatDeliveryDate,
  NEXT_STATUS,
  STATUS_VARIANT,
  waLink,
} from './order-status-meta'
import { OrderDetails } from './order-details'
import type { ViewMode } from './view-mode'
import { useTranslations } from 'next-intl'

/**
 * Um pedido, em card ou linha. O RESUMO muda entre os dois modos; o grupo de
 * ações (WhatsApp, próximo status, expandir) e o detalhe expandido são
 * idênticos e ficam uma vez só — duplicar ~190 linhas por modo seria um
 * passivo de manutenção.
 */
export function OrderItem({
  order,
  view,
  expanded,
  onToggle,
  onUpdateStatus,
  onChanged,
  productImages,
}: {
  order: PaginatedOrders['orders'][number]
  view: ViewMode
  expanded: boolean
  onToggle: () => void
  onUpdateStatus: (id: string, status: OrderStatus) => void
  onChanged: () => void
  productImages: Record<string, string | undefined>
}) {
  const t = useTranslations('orders')
  const ta = useTranslations('admin.orders')
  const deliveryDate = formatDeliveryDate(order.deliveryDate)
  const next = NEXT_STATUS[order.status]
  const aberto = expanded
  const capa = productImages[order.items[0]?.productId]

  const actions = (
    <div className="flex w-full items-center gap-1.5 sm:w-auto">
      <a
        href={waLink(order.customerPhone)}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`Falar com ${order.customerName} no WhatsApp`}
        title={order.customerPhone}
        className="inline-flex size-11 items-center justify-center rounded-md border border-border bg-card text-muted-foreground transition-colors hover:border-musgo hover:text-musgo sm:size-9"
      >
        <MessageCircle className="size-4" strokeWidth={1.5} />
      </a>
      {next && (
        <Button size="sm" className="h-11 flex-1 sm:h-7 sm:flex-none" onClick={() => onUpdateStatus(order.id, next)}>
          {ta(`actions.${order.status}`)}
        </Button>
      )}
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={aberto}
        aria-label={aberto ? ta('item.hideDetails') : ta('item.showDetails')}
        className="inline-flex size-11 items-center justify-center rounded-md border border-border bg-card text-muted-foreground transition-colors hover:border-vinho hover:text-vinho sm:size-9"
      >
        <ChevronDown
          className={`size-4 transition-transform ${aberto ? 'rotate-180' : ''}`}
          strokeWidth={1.5}
        />
      </button>
    </div>
  )

  if (view === 'lista') {
    return (
      <li className="flex flex-col bg-card">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-3 sm:px-4">
          <span className="relative size-10 shrink-0 overflow-hidden bg-muted">
            {capa ? (
              <SmartImage src={capa} alt="" fill sizes="40px" className="object-cover" />
            ) : (
              <span className="flex h-full items-center justify-center text-texto-suave">
                <ImageOff className="size-3.5" strokeWidth={1.5} />
              </span>
            )}
          </span>

          <div className="min-w-0 flex-1">
            <p className="truncate font-medium text-foreground">{order.customerName}</p>
            <p className="text-xs text-texto-suave">
              {formatDateTime(order.createdAt)} ·{' '}
              {ta('item.itemCount', { count: order.items.length })}
              {deliveryDate
                ? ta('item.deliveryOn', { date: deliveryDate })
                : ''}
            </p>
          </div>

          <Badge variant={STATUS_VARIANT[order.status]}>
            {t(`status.${order.status}`)}
          </Badge>
          <span className="ml-auto text-right sm:w-24 font-semibold tabular-nums text-foreground">
            {formatCurrency(order.total)}
          </span>

          {actions}
        </div>

        {expanded && <OrderDetails order={order} onUpdateStatus={onUpdateStatus} onChanged={onChanged} />}
      </li>
    )
  }

  return (
    <li className="flex flex-col rounded-md border border-border bg-card">
      <div className="flex flex-col gap-4 p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate font-medium text-foreground">
              {order.customerName}
            </p>
            <p className="text-xs text-texto-suave">
              {formatDateTime(order.createdAt)} ·{' '}
              {ta('item.itemCount', { count: order.items.length })}
            </p>
          </div>
          <Badge variant={STATUS_VARIANT[order.status]}>
            {t(`status.${order.status}`)}
          </Badge>
        </div>

        <ul className="flex flex-wrap gap-2" aria-label={ta('orderItemsLabel')}>
          {order.items.slice(0, 5).map((item) => {
            const img = productImages[item.productId]
            return (
              <li
                key={`${item.productId}:${item.variantLabel ?? ''}`}
                title={`${item.quantity}× ${item.name}`}
                className="relative size-11 shrink-0 overflow-hidden rounded-md bg-muted"
              >
                {img ? (
                  <SmartImage src={img} alt="" fill sizes="44px" className="object-cover" />
                ) : (
                  <span className="flex h-full items-center justify-center text-texto-suave">
                    <ImageOff className="size-3.5" strokeWidth={1.5} />
                  </span>
                )}
                {item.quantity > 1 && (
                  <span className="absolute bottom-0 right-0 bg-tinta px-1 text-[0.5625rem] font-medium text-creme">
                    {item.quantity}
                  </span>
                )}
              </li>
            )
          })}
          {order.items.length > 5 && (
            <li className="flex size-11 shrink-0 items-center justify-center bg-muted text-nano text-texto-suave">
              +{order.items.length - 5}
            </li>
          )}
        </ul>

        <p className="-mt-1 line-clamp-1 text-xs text-muted-foreground">
          {order.items.slice(0, 2).map((item) => `${item.quantity}× ${item.name}`).join(' · ')}
          {order.items.length > 2 ? ` · +${order.items.length - 2} item(ns)` : ''}
        </p>

        {(order.deliveryDate || order.deliveryTimeWindow) && (
          <p className="flex items-center gap-2 text-xs text-texto-suave">
            <CalendarClock className="size-3.5 shrink-0" strokeWidth={1.5} />
            {deliveryDate ?? ta('item.noDate')}
            {order.deliveryTimeWindow
              ? ` · ${t(`deliveryWindow.${order.deliveryTimeWindow}`)}`
              : ''}
            {order.deliveryMethod === 'retirada' ? ta('item.pickupSuffix') : ''}
          </p>
        )}

        <div className="mt-auto flex flex-wrap items-center justify-between gap-x-2 gap-y-3 border-t border-border pt-4">
          <span className="text-xl font-semibold tabular-nums text-foreground">
            {formatCurrency(order.total)}
          </span>
          {actions}
        </div>
      </div>

      {expanded && <OrderDetails order={order} onUpdateStatus={onUpdateStatus} onChanged={onChanged} />}
    </li>
  )
}
