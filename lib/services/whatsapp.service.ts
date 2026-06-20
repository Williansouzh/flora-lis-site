import type { Order } from '@/types/order'
import { PIX_KEY, STORE_NAME, WHATSAPP_NUMBER } from '@/lib/constants'
import { formatCurrency, formatDateShort } from '@/lib/utils/format'

/**
 * Monta a mensagem do pedido e a URL do WhatsApp.
 * Mantido como service puro (sem dependências de framework) para ser testável
 * e reutilizável no client e no server.
 */
export function buildOrderMessage(order: Order): string {
  const lines: string[] = []

  lines.push(`*Novo pedido — ${STORE_NAME}* 🌸`)
  lines.push('')
  lines.push('*Itens:*')
  for (const item of order.items) {
    lines.push(
      `• ${item.quantity}x ${item.name} — ${formatCurrency(item.unitPrice)}`,
    )
  }
  lines.push('')
  lines.push(`Subtotal: ${formatCurrency(order.subtotal)}`)
  if (order.discount > 0) {
    lines.push(`Desconto: -${formatCurrency(order.discount)}`)
  }
  lines.push(`*Total: ${formatCurrency(order.total)}*`)
  lines.push('')

  lines.push('*Cliente:*')
  lines.push(`${order.customerName}`)
  lines.push(`📞 ${order.customerPhone}`)
  lines.push('')

  const a = order.address
  lines.push('*Entrega para:*')
  lines.push(`${a.recipientName}`)
  lines.push(
    `${a.street}, ${a.number}${a.complement ? ` - ${a.complement}` : ''}`,
  )
  lines.push(`${a.neighborhood} — ${a.city}/${a.state}`)
  lines.push(`CEP: ${a.zipCode}`)
  if (order.deliveryDate) {
    lines.push(`🗓️ Data desejada: ${formatDateShort(order.deliveryDate)}`)
  }
  if (a.deliveryNotes) {
    lines.push(`📝 Observações: ${a.deliveryNotes}`)
  }
  lines.push('')

  lines.push(`*Pagamento via Pix* — chave: ${PIX_KEY}`)
  lines.push(
    'Vou enviar o comprovante por aqui para confirmar o pedido. Obrigado! 💐',
  )

  return lines.join('\n')
}

export function buildWhatsAppUrl(order: Order): string {
  const text = encodeURIComponent(buildOrderMessage(order))
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${text}`
}
