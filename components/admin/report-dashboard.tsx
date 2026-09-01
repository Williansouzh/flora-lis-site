'use client'

import { Download, Package, ReceiptText, ShoppingBag, TrendingUp, Wallet } from 'lucide-react'
import { useTranslations } from 'next-intl'
import type { StockMetrics } from '@/types/metrics'
import { formatCurrency } from '@/lib/utils/format'

const PAYMENT_LABELS: Record<string, string> = {
  pix: 'Pix', cartao: 'Cartão', dinheiro: 'Dinheiro',
  cartao_debito: 'Débito', cartao_credito: 'Crédito', multiplo: 'Múltiplo',
  outro: 'Outro',
}

export function ReportDashboard({ metrics, days }: { metrics: StockMetrics; days: number }) {
  const tm = useTranslations('admin.reports')
  const { sales } = metrics
  const cards = [
    ['Receita líquida', formatCurrency(sales.revenue), TrendingUp, `${signed(sales.revenueChange)} vs. período anterior`],
    ['Ticket médio', formatCurrency(sales.averageTicket), ReceiptText, `${sales.orders} pedidos pagos`],
    ['Lucro bruto', formatCurrency(sales.profit), Wallet, `margem ${(sales.margin * 100).toFixed(1)}%`],
    ['Itens por pedido', sales.itemsPerOrder.toFixed(1), ShoppingBag, `${formatCurrency(sales.cogs)} em custo`],
    ['Descontos', formatCurrency(sales.discounts), ReceiptText, `${formatCurrency(sales.grossRevenue)} de receita bruta`],
    ['Reembolsos', formatCurrency(sales.refunds), Wallet, 'deduzidos da receita líquida'],
  ] as const
  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <a href={`/api/admin/exports/report?days=${days}`} className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-vinho px-4 text-sm font-semibold text-primary-foreground hover:brightness-110"><Download className="size-4" />{tm('exportCsv')}</a>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        {cards.map(([label, value, Icon, hint]) => <div key={label} className="rounded-md border border-border bg-card p-4"><div className="flex justify-between text-sm text-muted-foreground"><span>{label}</span><Icon className="size-4 text-primary" /></div><p className="mt-2 text-2xl font-semibold tabular-nums text-foreground">{value}</p><p className="mt-1 text-xs text-muted-foreground">{hint}</p></div>)}
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Breakdown title={tm('byChannel')} rows={Object.entries(metrics.salesByOrigin).map(([key, value]) => ({ label: key === 'pdv' ? tm('channel.pdv') : 'Loja virtual', ...value }))} />
        <Breakdown title={tm('byPayment')} rows={Object.entries(metrics.salesByPayment).map(([key, value]) => ({ label: PAYMENT_LABELS[key] ?? key, ...value }))} />
      </div>
      <section className="overflow-hidden rounded-md border border-border bg-card">
        <div className="border-b border-border px-5 py-4"><h2 className="font-heading text-xl text-bordo">{tm('topProducts')}</h2><p className="text-sm text-texto-suave">Pedidos pagos nos últimos {days} dias.</p></div>
        <div className="overflow-x-auto"><table className="w-full min-w-[620px] text-sm"><thead className="bg-creme/50 text-left text-texto-suave"><tr><th className="px-5 py-3">{tm('product')}</th><th className="px-5 py-3 text-right">{tm('units')}</th><th className="px-5 py-3 text-right">{tm('revenue')}</th><th className="px-5 py-3 text-right">{tm('grossProfit')}</th></tr></thead><tbody className="divide-y divide-border">{metrics.topProducts.map((p) => <tr key={p.productId}><td className="px-5 py-3 font-medium"><Package className="mr-2 inline size-4 text-dourado" />{p.name}</td><td className="px-5 py-3 text-right">{p.units}</td><td className="px-5 py-3 text-right">{formatCurrency(p.revenue)}</td><td className="px-5 py-3 text-right">{formatCurrency(p.profit)}</td></tr>)}{!metrics.topProducts.length && <tr><td colSpan={4} className="px-5 py-10 text-center text-texto-suave">{tm('emptyPaid')}</td></tr>}</tbody></table></div>
      </section>
    </div>
  )
}

function Breakdown({ title, rows }: { title: string; rows: { label: string; orders: number; revenue: number }[] }) {
  const tm = useTranslations('admin.reports')
  const max = Math.max(...rows.map((r) => r.revenue), 1)
  return <section className="rounded-xl border border-border bg-background p-5"><h2 className="font-heading text-xl text-bordo">{title}</h2><div className="mt-4 space-y-4">{rows.map((row) => <div key={row.label}><div className="mb-1 flex justify-between text-sm"><span>{row.label} <span className="text-texto-suave">· {row.orders}</span></span><strong>{formatCurrency(row.revenue)}</strong></div><div className="h-2 overflow-hidden rounded-full bg-creme"><div className="h-full rounded-full bg-vinho" style={{ width: `${row.revenue / max * 100}%` }} /></div></div>)}{!rows.length && <p className="text-sm text-texto-suave">{tm('empty')}</p>}</div></section>
}

const signed = (value: number) => `${value >= 0 ? '↑' : '↓'} ${Math.abs(value * 100).toFixed(1)}%`
