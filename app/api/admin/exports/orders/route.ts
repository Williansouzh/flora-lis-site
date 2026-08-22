import { orderRepository } from '@/lib/repositories'
import { withAdminSession } from '@/lib/api/route-helpers'
import { csvFile, csvResponse } from '@/lib/utils/csv'
import { getTranslations } from 'next-intl/server'
import type { OrderStatus, PosPaymentMethod } from '@/types/order'

export const GET = withAdminSession(async () => {
  const [t, columns] = await Promise.all([
    getTranslations('orders'),
    getTranslations('admin.exports.orders.columns'),
  ])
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
    [
      columns('id'), columns('date'), columns('customer'), columns('phone'),
      columns('origin'), columns('delivery'), columns('payment'),
      columns('status'), columns('subtotal'), columns('discount'),
      columns('refund'), columns('netTotal'), columns('products'),
    ],
    orders.map((o) => [
      o.id, new Date(o.createdAt).toLocaleString('pt-BR'), o.customerName,
      o.customerPhone, o.origin ?? 'online', o.deliveryMethod,
      t(`payment.${o.paymentMethod as PosPaymentMethod}`),
      t(`status.${o.status as OrderStatus}`), money(o.subtotal), money(o.discount),
      money(o.refundedAmount ?? 0), money(o.total - (o.refundedAmount ?? 0)),
      o.items.map((i) => `${i.name}${i.variantLabel ? ` (${i.variantLabel})` : ''} x${i.quantity}`).join(' | '),
    ]),
  )
  return csvResponse(`pedidos-${new Date().toISOString().slice(0, 10)}.csv`, content)
})

/*
 * Separador decimal FIXO em vírgula, deliberadamente — e não pelo locale de
 * quem exporta. O Excel interpreta o separador conforme a configuração da
 * máquina que abre o arquivo, então formatar por locale trocaria um formato
 * previsível por um que depende do destino. Revisitar quando houver operador
 * fora do pt-BR: a saída provavelmente vira ponto canônico ou um `sep=`
 * declarado no topo do arquivo.
 */
const money = (cents: number) => (cents / 100).toFixed(2).replace('.', ',')
