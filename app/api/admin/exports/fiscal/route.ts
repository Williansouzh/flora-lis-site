import { orderRepository } from '@/lib/repositories'
import { withAdminSession } from '@/lib/api/route-helpers'
import { csvFile, csvResponse } from '@/lib/utils/csv'

export const GET = withAdminSession(async ({ request }) => {
  const requested = new URL(request.url).searchParams.get('month')
  const month = /^\d{4}-\d{2}$/.test(requested ?? '') ? requested! : new Date().toISOString().slice(0, 7)
  const orders = []
  let page = 1
  let pages = 1
  do {
    const result = await orderRepository.findAllPaginated({ page, limit: 100 })
    orders.push(...result.orders)
    pages = result.pages
    page += 1
  } while (page <= pages)
  const fiscal = orders.filter((order) =>
    order.createdAt.startsWith(month) && order.fiscal?.status === 'autorizada',
  )
  return csvResponse(
    `documentos-fiscais-${month}.csv`,
    csvFile(
      ['Pedido', 'Data', 'Tipo', 'Número', 'Série', 'Chave', 'Total (R$)', 'DANFE', 'XML guardado'],
      fiscal.map((order) => [
        order.id, new Date(order.createdAt).toLocaleString('pt-BR'),
        order.fiscal?.docType.toUpperCase(), order.fiscal?.numero,
        order.fiscal?.serie, order.fiscal?.chave,
        (order.total / 100).toFixed(2).replace('.', ','),
        order.fiscal?.danfeUrl, order.fiscal?.hasXml ? 'Sim' : 'Não',
      ]),
    ),
  )
})
