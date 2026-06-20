import { CalendarDays, Package, ShoppingBag, TrendingUp } from 'lucide-react'
import {
  eventRepository,
  orderRepository,
  productRepository,
} from '@/lib/repositories'
import { formatCurrency } from '@/lib/utils/format'
import { ORDER_STATUS_LABELS } from '@/types/order'

export const dynamic = 'force-dynamic'

export default async function DashboardPage() {
  const [products, events, orders] = await Promise.all([
    productRepository.findAll(),
    eventRepository.findAll(true),
    orderRepository.findAll(),
  ])

  const revenue = orders
    .filter((o) => o.status !== 'cancelado')
    .reduce((sum, o) => sum + o.total, 0)

  const stats = [
    {
      label: 'Faturamento',
      value: formatCurrency(revenue),
      icon: TrendingUp,
    },
    { label: 'Pedidos', value: String(orders.length), icon: ShoppingBag },
    { label: 'Produtos', value: String(products.length), icon: Package },
    { label: 'Eventos', value: String(events.length), icon: CalendarDays },
  ]

  const recent = orders.slice(0, 6)

  return (
    <div className="space-y-8">
      <header>
        <h1 className="font-heading text-3xl text-bordo">Visão geral</h1>
        <p className="text-texto-suave">
          Acompanhe os números da floricultura em tempo real.
        </p>
      </header>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {stats.map(({ label, value, icon: Icon }) => (
          <div
            key={label}
            className="rounded-xl border border-border bg-background p-5"
          >
            <div className="flex items-center justify-between">
              <span className="text-sm text-texto-suave">{label}</span>
              <Icon className="size-4 text-dourado" />
            </div>
            <p className="mt-2 font-heading text-2xl text-foreground">{value}</p>
          </div>
        ))}
      </div>

      <section className="rounded-xl border border-border bg-background">
        <h2 className="border-b border-border px-5 py-4 font-heading text-xl text-foreground">
          Pedidos recentes
        </h2>
        {recent.length === 0 ? (
          <p className="px-5 py-8 text-center text-texto-suave">
            Nenhum pedido ainda.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {recent.map((order) => (
              <li
                key={order.id}
                className="flex items-center justify-between px-5 py-4"
              >
                <div>
                  <p className="font-medium text-foreground">
                    {order.customerName}
                  </p>
                  <p className="text-sm text-texto-suave">
                    {order.items.length} item(ns) ·{' '}
                    {ORDER_STATUS_LABELS[order.status]}
                  </p>
                </div>
                <span className="font-medium text-bordo">
                  {formatCurrency(order.total)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
