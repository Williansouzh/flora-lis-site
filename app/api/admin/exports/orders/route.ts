import { orderRepository } from '@/lib/repositories'
import { withAdminSession } from '@/lib/api/route-helpers'
import { csvFile, csvResponse } from '@/lib/utils/csv'
import { ORDER_STATUS_LABELS, POS_PAYMENT_LABELS, type PosPaymentMethod } from '@/types/order'

export const GET = withAdminSession(async () => {
  const orders = []
  let page = 1
  let pages = 1
  do {
    const batch = await orderRepository.findAllPaginated({ page, limit: 100 })
    orders.push(...batch.orders)
    pages = batch.pages
    page += 1
  } while (page <= pages)
  const content = csvFile(
    ['ID', 'Data', 'Cliente', 'Telefone', 'Origem', 'Entrega', 'Pagamento', 'Status', 'Subtotal', 'Desconto', 'Reembolso', 'Total líquido', 'Produtos'],
    orders.map((o) => [
      o.id, new Date(o.createdAt).toLocaleString('pt-BR'), o.customerName,
      o.customerPhone, o.origin ?? 'online', o.deliveryMethod,
      POS_PAYMENT_LABELS[o.paymentMethod as PosPaymentMethod] ?? o.paymentMethod,
      ORDER_STATUS_LABELS[o.status], money(o.subtotal), money(o.discount),
      money(o.refundedAmount ?? 0), money(o.total - (o.refundedAmount ?? 0)),
      o.items.map((i) => `${i.name}${i.variantLabel ? ` (${i.variantLabel})` : ''} x${i.quantity}`).join(' | '),
    ]),
  )
  return csvResponse(`pedidos-${new Date().toISOString().slice(0, 10)}.csv`, content)
})

const money = (cents: number) => (cents / 100).toFixed(2).replace('.', ',')
