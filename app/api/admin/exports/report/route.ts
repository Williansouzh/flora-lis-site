import { metricsRepository } from '@/lib/repositories'
import { withAdminSession } from '@/lib/api/route-helpers'
import { csvFile, csvResponse } from '@/lib/utils/csv'

export const GET = withAdminSession(async ({ request }) => {
  const days = Math.min(365, Math.max(1, Number(new URL(request.url).searchParams.get('days') ?? 30)))
  const metrics = await metricsRepository.getOverview(days)
  const rows: unknown[][] = [
    ['Receita líquida', money(metrics.sales.revenue)],
    ['Receita bruta', money(metrics.sales.grossRevenue)],
    ['Pedidos pagos', metrics.sales.orders],
    ['Ticket médio', money(metrics.sales.averageTicket)],
    ['Descontos', money(metrics.sales.discounts)],
    ['Reembolsos', money(metrics.sales.refunds)],
    ['Custo dos produtos', money(metrics.sales.cogs)],
    ['Lucro bruto estimado', money(metrics.sales.profit)],
    ['Margem', `${(metrics.sales.margin * 100).toFixed(1)}%`],
    ['Itens por pedido', metrics.sales.itemsPerOrder.toFixed(2)],
    [],
    ['TOP PRODUTOS', 'Unidades', 'Receita', 'Lucro'],
    ...metrics.topProducts.map((p) => [p.name, p.units, money(p.revenue), money(p.profit)]),
  ]
  return csvResponse(`relatorio-${days}d-${new Date().toISOString().slice(0, 10)}.csv`, csvFile(['Indicador', 'Valor', 'Receita', 'Lucro'], rows))
})

const money = (cents: number) => (cents / 100).toFixed(2).replace('.', ',')
