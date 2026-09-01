import { AlertTriangle } from 'lucide-react'
import { useTranslations } from 'next-intl'
import type { Order } from '@/types/order'

/** Estado financeiro que exige atenção: reembolso, contingência e divergências. */
export function PaymentReconciliationAlert({ order }: { order: Order }) {
  const t = useTranslations('admin.orders')
  if (order.refundStatus === 'refunded') {
    return (
      <p className="mt-4 border border-green-200 bg-green-50 px-3 py-2 text-xs text-green-800">
        Reembolso integral confirmado no Mercado Pago
        {order.gatewayRefundId ? ` · ${order.gatewayRefundId}` : ''}.
      </p>
    )
  }
  if (order.refundStatus === 'processing') {
    return (
      <p role="status" className="mt-4 border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
        {t('reconciliation.refundPending')}
      </p>
    )
  }
  if (order.paymentFallbackUsed) {
    return (
      <p
        role="status"
        className="mt-4 flex gap-2 border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900"
      >
        <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
        <span>
          Mercado Pago indisponível: a política da loja gerou Pix direto e a
          confirmação deste pedido é manual.
          {order.paymentInitializationLastError
            ? ` Motivo: ${order.paymentInitializationLastError}`
            : ''}
        </span>
      </p>
    )
  }
  if (!order.paymentReconciliationIssue && order.refundStatus !== 'failed') {
    return null
  }
  /*
   * As mensagens de divergência vivem no catálogo, chaveadas pelo MESMO
   * identificador que a API emite em `paymentReconciliationIssue` — igual ao
   * padrão dos códigos de erro. Um motivo desconhecido cai no texto genérico
   * em vez de deixar a tela sem explicação.
   */
  const issue = order.paymentReconciliationIssue ?? ''
  const message = t.has(`reconciliation.${issue}`)
    ? t(`reconciliation.${issue}`)
    : t('reconciliation.fallback')
  return (
    <p
      role="alert"
        className="mt-4 flex gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-800"
    >
      <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span>
        {message}
        {order.refundLastError ? ` Motivo: ${order.refundLastError}` : ''}
      </span>
    </p>
  )
}
