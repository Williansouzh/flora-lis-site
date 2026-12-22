import { notFound, redirect } from 'next/navigation'
import { getCurrentSession } from '@/lib/services/auth.service'
import {
  orderRepository,
  settingsRepository,
  tenantRepository,
} from '@/lib/repositories'
import { formatCurrency, formatDateTime } from '@/lib/utils/format'
import { type DeliveryTimeWindow, type PosPaymentMethod } from '@/types/order'
import { ReceiptFiscal } from '@/components/admin/orders/receipt-fiscal'
import { ReceiptToolbar } from '@/components/admin/orders/receipt-toolbar'
import Image from 'next/image'
import { getTranslations } from 'next-intl/server'

export const dynamic = 'force-dynamic'

const PAYMENT_LABELS: Record<string, string> = {
  pix: 'Pix',
  cartao: 'Cartão',
}

/**
 * Recibo do pedido — "notinha" NÃO FISCAL para o lojista imprimir e enviar com
 * o arranjo. Rota própria (fora do grupo `(dashboard)`) para imprimir sem o
 * menu do painel. Quando a venda tem nota, o cupom fiscal é outro papel: o PDF
 * do provedor, aberto por `ReceiptFiscal`.
 */
export default async function OrderReceiptPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const session = await getCurrentSession()
  const t = await getTranslations('orders')
  const tr = await getTranslations('admin.orders.receipt')
  if (!session) redirect('/admin/login')

  const { id } = await params
  const [order, store, settings] = await Promise.all([
    orderRepository.findById(id).catch(() => null),
    tenantRepository.current().catch(() => null),
    settingsRepository.getAdmin().catch(() => null),
  ])
  if (!order) notFound()

  const storeName = store?.name ?? 'Floricultura'
  const whatsapp = settings?.whatsappNumber?.trim()
  const address = settings?.theme?.footerAddress?.trim()
  const logoUrl = settings?.theme?.logoUrl?.trim()
  const shortId = order.id.slice(-6).toUpperCase()

  const lineItems = order.items.map((item) => ({
    label: `${item.quantity}× ${item.name}${item.variantLabel ? ` (${item.variantLabel})` : ''}`,
    total: item.unitPrice * item.quantity,
  }))

  const extraLines: { label: string; value: number }[] = []
  if (order.deliveryFee)
    extraLines.push({ label: 'Entrega', value: order.deliveryFee })
  if (order.giftCardFee)
    extraLines.push({ label: 'Cartão presente', value: order.giftCardFee })
  if (order.discount)
    extraLines.push({ label: 'Desconto', value: -order.discount })

  const timeWindow =
    order.deliveryTimeWindow &&
    t(`deliveryWindow.${order.deliveryTimeWindow as DeliveryTimeWindow}`)

  const isPos = order.origin === 'pdv'

  return (
    <div className="mx-auto max-w-md bg-white px-6 py-8 text-sm text-neutral-900 print:max-w-none print:px-0 print:py-0">
      {/* Impressão em bobina 80mm (impressora térmica) — a tela segue confortável. */}
      <style>{`@media print { @page { size: 80mm auto; margin: 4mm; } html, body { background: #fff; } }`}</style>
      <ReceiptToolbar />
      {order.fiscal && <ReceiptFiscal fiscal={order.fiscal} />}

      <header className="border-b border-dashed border-neutral-300 pb-4 text-center">
        {logoUrl && (
          <div className="relative mx-auto mb-3 h-16 w-32">
            <Image
              src={logoUrl}
              alt={`Logo ${storeName}`}
              fill
              sizes="128px"
              className="object-contain"
              priority
            />
          </div>
        )}
        <h1 className="font-heading text-2xl text-neutral-900">{storeName}</h1>
        {address && <p className="mt-1 text-xs text-neutral-500">{address}</p>}
        {whatsapp && (
          <p className="text-xs text-neutral-500">WhatsApp: {whatsapp}</p>
        )}
      </header>

      <section className="flex justify-between border-b border-dashed border-neutral-300 py-3 text-xs text-neutral-600">
        <span>
          {isPos ? 'Venda ' : 'Pedido '}
          <strong className="text-neutral-900">#{shortId}</strong>
          {isPos && ' · Balcão'}
        </span>
        <span>{formatDateTime(order.createdAt)}</span>
      </section>

      <section className="border-b border-dashed border-neutral-300 py-3">
        <p className="font-medium text-neutral-900">{order.customerName}</p>
        {order.customerPhone && (
          <p className="text-xs text-neutral-600">{order.customerPhone}</p>
        )}
        {isPos ? null : order.deliveryMethod === 'retirada' ? (
          <p className="mt-1 text-xs text-neutral-600">
            Retirada{order.pickupPoint ? `: ${order.pickupPoint.name}` : ''}
            {order.pickupPoint?.address
              ? ` — ${order.pickupPoint.address}`
              : ''}
          </p>
        ) : order.address ? (
          <p className="mt-1 text-xs text-neutral-600">
            Entrega: {order.address.street}, {order.address.number}
            {order.address.complement ? ` — ${order.address.complement}` : ''}
            {' · '}
            {order.address.neighborhood} · {order.address.city}/
            {order.address.state}
            {' · CEP '}
            {order.address.zipCode}
          </p>
        ) : null}
        {(order.deliveryDate || timeWindow) && (
          <p className="mt-1 text-xs text-neutral-600">
            {order.deliveryDate ? `Data: ${order.deliveryDate}` : ''}
            {timeWindow ? ` · ${timeWindow}` : ''}
          </p>
        )}
      </section>

      <section className="border-b border-dashed border-neutral-300 py-3">
        <table className="w-full">
          <tbody>
            {lineItems.map((line, i) => (
              <tr key={i}>
                <td className="py-0.5 pr-2 align-top">{line.label}</td>
                <td className="py-0.5 whitespace-nowrap text-right align-top">
                  {formatCurrency(line.total)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="py-3">
        <table className="w-full text-xs">
          <tbody>
            <tr>
              <td className="py-0.5">{tr('subtotal')}</td>
              <td className="py-0.5 text-right">
                {formatCurrency(order.subtotal)}
              </td>
            </tr>
            {extraLines.map((line, i) => (
              <tr key={i}>
                <td className="py-0.5">{line.label}</td>
                <td className="py-0.5 text-right">
                  {formatCurrency(line.value)}
                </td>
              </tr>
            ))}
            <tr className="border-t border-neutral-300 text-base font-semibold text-neutral-900">
              <td className="pt-2">Total</td>
              <td className="pt-2 text-right">{formatCurrency(order.total)}</td>
            </tr>
          </tbody>
        </table>
        {order.payments && order.payments.length > 0 ? (
          <div className="mt-2 text-xs text-neutral-600">
            <p className="font-medium">{tr('payment')}</p>
            {order.payments.map((pay, i) => (
              <p key={i} className="flex justify-between">
                <span>{t(`payment.${pay.method as PosPaymentMethod}`)}</span>
                <span>{formatCurrency(pay.amount)}</span>
              </p>
            ))}
          </div>
        ) : (
          <p className="mt-2 text-xs text-neutral-600">
            Pagamento:{' '}
            {PAYMENT_LABELS[order.paymentMethod] ?? order.paymentMethod}
          </p>
        )}
      </section>

      {order.giftCard?.message && (
        <section className="border-t border-dashed border-neutral-300 py-3 text-xs text-neutral-700">
          <p className="font-medium">{tr('cardMessage')}</p>
          <p className="mt-1 italic">“{order.giftCard.message}”</p>
          {(order.giftCard.to || order.giftCard.from) && (
            <p className="mt-1 text-neutral-500">
              {order.giftCard.to ? `Para ${order.giftCard.to}` : ''}
              {order.giftCard.from ? ` · De ${order.giftCard.from}` : ''}
            </p>
          )}
        </section>
      )}

      <footer className="border-t border-dashed border-neutral-300 pt-4 text-center text-[0.65rem] leading-relaxed text-neutral-400">
        {order.fiscal?.status === 'autorizada' ? (
          <p>
            Documento fiscal autorizado
            {order.fiscal.chave ? ` — chave ${order.fiscal.chave}` : ''}.
            {order.fiscal.danfeUrl && (
              <>
                {' '}
                <a href={order.fiscal.danfeUrl}>{tr('openDanfe')}</a>
              </>
            )}
          </p>
        ) : (
          <p>{tr('notFiscal')}</p>
        )}
        <p>{tr('thanks')}</p>
      </footer>
    </div>
  )
}
