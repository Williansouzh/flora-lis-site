import { Printer } from 'lucide-react'
import { NativeSelect } from '@/components/ui/select'
import { formatCurrency } from '@/lib/utils/format'
import type { Order, OrderStatus } from '@/types/order'
import {
  allowedManualStatuses,
  cancelConfirmation,
} from './order-status-meta'
import { PaymentReconciliationAlert } from './payment-reconciliation-alert'
import { OrderResolutions } from './order-resolutions'
import { FiscalOrderStatus } from './fiscal-order-status'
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
  return (
    <div className="border-t border-border px-5 py-4 text-sm">
      <div className="grid gap-4">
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
              🎁 Cartão: “{order.giftCard.message}”
              {order.giftCard.to ? ` — para ${order.giftCard.to}` : ''}
              {order.giftCard.from ? `, de ${order.giftCard.from}` : ''}
            </p>
          )}
        </div>
      </div>
      <PaymentReconciliationAlert order={order} />
      <FiscalOrderStatus order={order} onChanged={onChanged} />

      {/*
        Mudança arbitrária de status fica AQUI, atrás de um clique
        para abrir o pedido — e não solta na lista, onde um toque
        errado alterava um pedido real sem confirmação.
      */}
      <div className="mt-4 border-t border-border pt-4">
        <label
          htmlFor={`status-${order.id}`}
          className="mb-1 block text-xs text-texto-suave"
        >
          Alterar status manualmente
        </label>
        <NativeSelect
          id={`status-${order.id}`}
          value={order.status}
          onChange={(e) => {
            const novo = e.target.value as OrderStatus
            if (
              novo === 'cancelado' &&
              !window.confirm(cancelConfirmation(order))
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
        <a
          href={`/admin/pedidos/${order.id}/recibo`}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-3 inline-flex items-center gap-2 rounded-lg border border-border px-3 py-1.5 text-xs text-texto-suave transition-colors hover:border-vinho hover:text-vinho"
        >
          <Printer className="size-3.5" /> Imprimir recibo
        </a>
      </div>

      <OrderResolutions order={order} onChanged={onChanged} />
    </div>
  )
}
