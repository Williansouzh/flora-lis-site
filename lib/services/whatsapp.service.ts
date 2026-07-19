import type { Order } from '@/types/order'
import { formatCurrency, formatDateShort } from '@/lib/utils/format'

/**
 * Monta a mensagem do pedido e a URL do WhatsApp.
 *
 * Multi-tenant: os dados da loja (nome, número, chave Pix) vêm SEMPRE por
 * parâmetro — nunca de constantes globais, que apontariam todas as lojas para
 * o WhatsApp e o Pix da plataforma.
 */
export interface StoreContact {
  storeName: string
  /** Número em formato internacional, só dígitos (ex.: 5511999999999). */
  whatsappNumber?: string
  /** Chave Pix da loja. Vazia = a loja combina o pagamento pelo WhatsApp. */
  pixKey?: string
  /** Nome do favorecido exibido na confirmação do pedido. */
  pixReceiverName?: string
}

export function buildOrderMessage(order: Order, store: StoreContact): string {
  const lines: string[] = []

  lines.push(`*Novo pedido — ${store.storeName}* 🌸`)
  lines.push('')
  lines.push('*Itens:*')
  for (const item of order.items) {
    const variant = item.variantLabel ? ` (${item.variantLabel})` : ''
    lines.push(
      `• ${item.quantity}x ${item.name}${variant} — ${formatCurrency(item.unitPrice)}`,
    )
  }
  lines.push('')
  lines.push(`Subtotal: ${formatCurrency(order.subtotal)}`)
  if (order.discount > 0) {
    lines.push(`Desconto: -${formatCurrency(order.discount)}`)
  }
  if (order.deliveryFee && order.deliveryFee > 0) {
    lines.push(`Entrega: ${formatCurrency(order.deliveryFee)}`)
  }
  if (order.giftCardFee && order.giftCardFee > 0) {
    lines.push(`Cartão: ${formatCurrency(order.giftCardFee)}`)
  }
  lines.push(`*Total: ${formatCurrency(order.total)}*`)
  lines.push('')

  lines.push('*Cliente:*')
  lines.push(`${order.customerName}`)
  lines.push(`📞 ${order.customerPhone}`)
  lines.push('')

  if (order.deliveryMethod === 'retirada' && order.pickupPoint) {
    lines.push('*Retirada em:*')
    lines.push(`${order.pickupPoint.name}`)
    lines.push(`${order.pickupPoint.address}`)
  } else if (order.address) {
    const a = order.address
    lines.push('*Entrega para:*')
    lines.push(`${a.recipientName}`)
    lines.push(
      `${a.street}, ${a.number}${a.complement ? ` - ${a.complement}` : ''}`,
    )
    lines.push(`${a.neighborhood} — ${a.city}/${a.state}`)
    lines.push(`CEP: ${a.zipCode}`)
    if (a.deliveryNotes) {
      lines.push(`📝 Observações: ${a.deliveryNotes}`)
    }
  }
  if (order.deliveryDate) {
    lines.push(`🗓️ Data desejada: ${formatDateShort(order.deliveryDate)}`)
  }
  lines.push('')

  if (order.giftCard?.message) {
    lines.push('*Cartão:*')
    lines.push(`"${order.giftCard.message}"`)
    if (order.giftCard.from || order.giftCard.to) {
      lines.push(
        `(${order.giftCard.to ? `Para ${order.giftCard.to}` : ''}${
          order.giftCard.from ? ` — De ${order.giftCard.from}` : ''
        })`.trim(),
      )
    }
    lines.push('')
  }

  if (store.pixKey) {
    lines.push(`*Pagamento via Pix* — chave: ${store.pixKey}`)
    lines.push(
      'Vou enviar o comprovante por aqui para confirmar o pedido. Obrigado! 💐',
    )
  } else {
    lines.push('Como faço para pagar? Obrigado! 💐')
  }

  return lines.join('\n')
}

/** URL do WhatsApp da loja com a mensagem do pedido. `null` sem número. */
export function buildWhatsAppUrl(order: Order, store: StoreContact): string | null {
  const digits = (store.whatsappNumber ?? '').replace(/\D/g, '')
  if (!digits) return null
  const text = encodeURIComponent(buildOrderMessage(order, store))
  return `https://wa.me/${digits}?text=${text}`
}
