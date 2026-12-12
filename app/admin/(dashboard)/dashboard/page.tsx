import type { ComponentType } from 'react'
import {
  AlertTriangle,
  CalendarClock,
  Package,
  PiggyBank,
  ShoppingBag,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react'
import {
  metricsRepository,
  orderRepository,
  tenantRepository,
} from '@/lib/repositories'
import { formatCurrency, plural } from '@/lib/utils/format'
import { ORDER_STATUSES, type OrderStatus } from '@/types/order'
import type { StockMetrics } from '@/types/metrics'
import { RevenueChartLazy } from '@/components/admin/revenue-chart-lazy'
import { NextStepsCard } from '@/components/admin/next-steps-card'
import { PlanUsageCard } from '@/components/admin/plan-usage-card'
import { GoLiveCard } from '@/components/admin/go-live-card'
import { getTranslations } from 'next-intl/server'
import { AdminPageHeader } from '@/components/admin/admin-page-header'

export const dynamic = 'force-dynamic'

const MOVEMENT_META: {
  key: keyof StockMetrics['movements']
  label: string
  color: string
}[] = [
  { key: 'entrada', label: 'Entradas', color: 'bg-rosa-suave' },
  { key: 'venda', label: 'Vendas', color: 'bg-dourado' },
  { key: 'ajuste', label: 'Ajustes', color: 'bg-vinho' },
  { key: 'perda', label: 'Perdas', color: 'bg-texto-suave' },
]

export default async function DashboardPage() {
  const tp = await getTranslations('admin.shell.pages')
  const t = await getTranslations('orders')
  const [metrics, orders, chartData, tenant, goLive] = await Promise.all([
    metricsRepository.getOverview(30),
    orderRepository.findAll(),
    metricsRepository.getDailyRevenue(30),
    tenantRepository.me().catch(() => null),
    tenantRepository.goLiveStatus().catch(() => null),
  ])

  const { sales, inventory, expiring, movements, ordersByStatus } = metrics
  const recent = orders.slice(0, 6)
  const maxMovement = Math.max(1, ...MOVEMENT_META.map((m) => movements[m.key]))

  const primary = [
    {
      label: 'Faturamento (30d)',
      value: formatCurrency(sales.revenue),
      icon: TrendingUp,
      hint: plural(sales.orders, 'pedido'),
    },
    {
      label: 'Lucro estimado (30d)',
      value: formatCurrency(sales.profit),
      icon: PiggyBank,
      hint: `margem ${Math.round(sales.margin * 100)}%`,
    },
    {
      label: 'Perdas (30d)',
      value: `${movements.perda} un.`,
      icon: TrendingDown,
      hint: `${movements.venda} vendidas`,
    },
    {
      label: 'A vencer (7d)',
      value: `${expiring.units} un.`,
      icon: CalendarClock,
      hint: plural(expiring.lots, 'lote'),
    },
  ]

  const inventoryCards = [
    {
      label: 'Estoque a custo',
      value: formatCurrency(inventory.valuationCost),
      icon: Wallet,
      hint: `${inventory.units} un. em ${inventory.products} produtos`,
    },
    {
      label: 'Estoque a preço de venda',
      value: formatCurrency(inventory.valuationRetail),
      icon: Package,
      hint: 'potencial de faturamento',
    },
    {
      label: 'Ruptura',
      value: plural(inventory.outOfStock, 'esgotado'),
      icon: AlertTriangle,
      hint: `${inventory.lowStock} com estoque baixo`,
    },
    {
      label: 'Pedidos (30d)',
      value: String(sales.orders),
      icon: ShoppingBag,
      hint: formatCurrency(sales.cogs) + ' em custo',
    },
  ]

  return (
    <div className="space-y-8">
      <AdminPageHeader title={tp('overview')} description={tp('last30')} />

      {goLive && <GoLiveCard initial={goLive} />}
      {tenant && !goLive?.live && tenant.usage.products === 0 && (
        <NextStepsCard />
      )}
      {tenant && <PlanUsageCard tenant={tenant} />}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {primary.map((s) => (
          <StatCard key={s.label} {...s} />
        ))}
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {inventoryCards.map((s) => (
          <StatCard key={s.label} {...s} />
        ))}
      </div>

      <section className="rounded-xl border border-border bg-background p-5">
        <h2 className="mb-4 font-heading text-xl text-foreground">
          Faturamento diário (30d)
        </h2>
        <RevenueChartLazy data={chartData} />
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-border bg-background p-5">
          <h2 className="font-heading text-xl text-foreground">
            Movimentações de estoque (30d)
          </h2>
          <ul className="mt-4 space-y-3">
            {MOVEMENT_META.map((m) => (
              <li key={m.key}>
                <div className="mb-1 flex items-center justify-between text-sm">
                  <span className="text-texto-suave">{m.label}</span>
                  <span className="font-medium text-foreground">
                    {movements[m.key]} un.
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-creme">
                  <div
                    className={`h-full rounded-full ${m.color}`}
                    style={{
                      width: `${(movements[m.key] / maxMovement) * 100}%`,
                    }}
                  />
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-xl border border-border bg-background p-5">
          <h2 className="font-heading text-xl text-foreground">
            Pedidos por status
          </h2>
          <ul className="mt-4 space-y-2">
            {(ORDER_STATUSES as readonly OrderStatus[]).map((status) => (
              <li
                key={status}
                className="flex items-center justify-between text-sm"
              >
                <span className="text-texto-suave">
                  {t(`status.${status}`)}
                </span>
                <span className="font-medium text-foreground">
                  {ordersByStatus[status] ?? 0}
                </span>
              </li>
            ))}
          </ul>
        </section>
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
                className="flex items-center justify-between gap-3 px-4 py-4 sm:px-5"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-foreground">
                    {order.customerName}
                  </p>
                  <p className="text-sm text-texto-suave">
                    {order.items.length} item(ns) ·{' '}
                    {t(`status.${order.status}`)}
                  </p>
                </div>
                <span className="shrink-0 font-medium tabular-nums text-bordo">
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

function StatCard({
  label,
  value,
  icon: Icon,
  hint,
}: {
  label: string
  value: string
  icon: ComponentType<{ className?: string }>
  hint?: string
}) {
  return (
    <div className="min-w-0 rounded-md border border-border bg-card p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-xs text-texto-suave sm:text-sm">{label}</span>
        <Icon className="size-4 shrink-0 text-dourado" />
      </div>
      <p className="mt-2 truncate font-heading text-lg tabular-nums text-foreground sm:text-2xl">
        {value}
      </p>
      {hint && <p className="mt-1 truncate text-xs text-texto-suave">{hint}</p>}
    </div>
  )
}
