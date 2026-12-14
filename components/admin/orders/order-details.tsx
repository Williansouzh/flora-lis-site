import { Printer } from 'lucide-react'
import { NativeSelect } from '@/components/ui/select'
import { formatCurrency } from '@/lib/utils/format'
import type { Order, OrderStatus } from '@/types/order'
import {
  allowedManualStatuses,
  cancelConfirmationKey,
} from './order-status-meta'
import { PaymentReconciliationAlert } from './payment-reconciliation-alert'
import { OrderResolutions } from './order-resolutions'
import { FiscalOrderStatus } from './fiscal-order-status'
import { BouquetApprovalPanel } from './bouquet-approval-panel'
import { ShippingLabelPanel } from './shipping-label-panel'
import { useTranslations } from 'next-intl'

/**
 * Detalhe expandido de um pedido: itens, entrega/retirada, cartão, alertas
 * financeiros e a troca manual de status. Compartilhado pelos modos card e
 * lista — antes eram ~90 linhas duplicadas por modo.
 */
export function OrderDetails({
  order,
  onUpdateStatus,
  onChanged,
}: {
  order: Order
  onUpdateStatus: (id: string, status: OrderStatus) => void
  onChanged: () => void
}) {
  const t = useTranslations('orders')
  const ta = useTranslations('admin.orders')
  const td = useTranslations('admin.orders.details')
  return (
    <div className="border-t border-border bg-muted/20 px-4 py-4 text-sm sm:px-5">
      <div className="grid gap-5 sm:grid-cols-2">
        <section className="min-w-0">
          <p className="mb-2 text-micro font-semibold uppercase tracking-wide text-muted-foreground">{td('items')}</p>
          <ul className="divide-y divide-border rounded-md border border-border bg-card">
            {order.items.map((item) => (
              <li key={`${item.productId}:${item.variantLabel ?? ''}`} className="flex items-center justify-between gap-3 px-3 py-2.5">
                <span className="min-w-0 text-foreground"><span className="font-semibold tabular-nums">{item.quantity}×</span> {item.name}{item.variantLabel ? ` (${item.variantLabel})` : ''}</span>
                <span className="shrink-0 tabular-nums text-muted-foreground">{formatCurrency(item.unitPrice * item.quantity)}</span>
              </li>
            ))}
          </ul>
        </section>
        <section className="min-w-0">
          <p className="mb-2 text-micro font-semibold uppercase tracking-wide text-muted-foreground">
            {order.deliveryMethod === 'retirada' ? td('pickup') : td('delivery')}
          </p>
          {order.deliveryMethod === 'retirada' && order.pickupPoint ? (
            <address className="not-italic text-muted-foreground">
              {order.pickupPoint.name}
              <br />
              {order.pickupPoint.address}
              <br />
              {td('phone')} {order.customerPhone}
            </address>
          ) : order.address ? (
            <address className="not-italic text-muted-foreground">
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
              {td('zipCode')} {order.address.zipCode}
              <br />
              {td('phone')} {order.customerPhone}
            </address>
          ) : null}
          {/*
            Campos extras: o que a loja perguntou neste pedido. Ficam junto do
            cliente e antes do cartão porque é o que a equipe precisa ler para
            executar a entrega (horário do velório, portaria, restrição).
          */}
          {order.extraFields && order.extraFields.length > 0 && (
            <dl className="mt-2 space-y-1 rounded-md bg-creme/60 px-2 py-1.5 text-xs">
              {order.extraFields.map((field) => (
                <div key={field.key} className="flex flex-wrap gap-x-1.5">
                  <dt className="text-texto-suave">{field.label}:</dt>
                  <dd className="font-medium text-foreground">{field.value}</dd>
                </div>
              ))}
            </dl>
          )}
          {order.giftCard?.message && (
            <p className="mt-2 rounded-md bg-creme/60 px-2 py-1.5 text-xs text-texto-suave">
              {td('giftCard', { message: order.giftCard.message })}
              {order.giftCard.to
                ? td('giftCardTo', { name: order.giftCard.to })
                : ''}
              {order.giftCard.from
                ? td('giftCardFrom', { name: order.giftCard.from })
                : ''}
              {order.giftCard.template && (
                <span className="mt-1 block text-foreground">
                  {td('giftCardTemplate', {
                    name: order.giftCard.template.name,
                    finish: td(
                      order.giftCard.template.finish === 'printed'
                        ? 'finishPrinted'
                        : 'finishHandwritten',
                    ),
                  })}
                </span>
              )}
            </p>
          )}
        </section>
      </div>
      <PaymentReconciliationAlert order={order} />
      <FiscalOrderStatus order={order} onChanged={onChanged} />
      <BouquetApprovalPanel order={order} onChanged={onChanged} />

      {/*
        Mudança arbitrária de status fica AQUI, atrás de um clique
        para abrir o pedido — e não solta na lista, onde um toque
        errado alterava um pedido real sem confirmação.
      */}
      <div className="mt-5 flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
        <label
          htmlFor={`status-${order.id}`}
          className="mb-1 block text-xs text-texto-suave"
        >
          {td('changeStatus')}
        </label>
        <NativeSelect
          id={`status-${order.id}`}
          value={order.status}
          onChange={(e) => {
            const novo = e.target.value as OrderStatus
            if (
              novo === 'cancelado' &&
              !window.confirm(
                ta(`cancel.${cancelConfirmationKey(order)}`, {
                  customer: order.customerName,
                }),
              )
            ) {
              return
            }
            onUpdateStatus(order.id, novo)
          }}
          className="w-full sm:w-56"
        >
          {allowedManualStatuses(order.status).map((s) => (
            <option key={s} value={s}>
              {t(`status.${s}`)}
            </option>
          ))}
        </NativeSelect>
        </div>
        <div className="flex flex-wrap gap-2">
        <a
          href={`/admin/pedidos/${order.id}/recibo`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-10 items-center gap-2 rounded-md border border-border bg-card px-3 py-2 text-xs font-medium text-foreground transition-colors hover:border-vinho hover:text-vinho"
        >
          <Printer className="size-3.5" /> {td('printReceipt')}
        </a>
        {order.giftCard?.template && (
          <a
            href={`/admin/pedidos/${order.id}/cartao`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-10 items-center gap-2 rounded-md border border-border bg-card px-3 py-2 text-xs font-medium text-foreground transition-colors hover:border-vinho hover:text-vinho"
          >
            <Printer className="size-3.5" /> {td('printCard')}
          </a>
        )}
        </div>
      </div>

      <ShippingLabelPanel order={order} onChanged={onChanged} />

      <OrderResolutions order={order} onChanged={onChanged} />
    </div>
  )
}
