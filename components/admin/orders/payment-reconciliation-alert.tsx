import { AlertTriangle } from 'lucide-react'
import type { Order } from '@/types/order'

/** Estado financeiro que exige atenção: reembolso, contingência e divergências. */
export function PaymentReconciliationAlert({ order }: { order: Order }) {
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
        Reembolso em processamento. O atendimento está bloqueado até a confirmação.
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
  const messages: Record<string, string> = {
    approved_after_order_cancelled:
      'Pagamento aprovado depois do cancelamento. Escolha “Cancelado” novamente para solicitar o reembolso.',
    payment_failed_after_fulfillment_started:
      'O pagamento falhou depois que o atendimento avançou. Interrompa a entrega e confira o gateway.',
    refund_failed:
      'O reembolso falhou e o pedido não foi cancelado. Escolha “Cancelado” novamente para tentar com segurança.',
    refund_completed_order_not_cancelled:
      'O gateway confirmou o reembolso, mas o cancelamento local não terminou. Escolha “Cancelado” novamente.',
    payment_initialization_failed:
      'A cobrança ainda não foi criada. O retry automático está agendado; não avance o atendimento até aparecer a instrução de pagamento.',
  }
  const message =
    messages[order.paymentReconciliationIssue ?? ''] ??
    'Existe uma divergência financeira que precisa de revisão.'
  return (
    <p
      role="alert"
      className="mt-4 flex gap-2 border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"
    >
      <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span>
        {message}
        {order.refundLastError ? ` Motivo: ${order.refundLastError}` : ''}
      </span>
    </p>
  )
}
