import type { FunnelSummary } from '@/lib/repositories/metrics.repository.api'
import { formatCurrency } from '@/lib/utils/format'

const pct = (n: number) => `${(n * 100).toFixed(1)}%`

/**
 * Funil de conversão em barras horizontais: cada estágio é proporcional às
 * visitas a produto (topo do funil), com a taxa de passagem do estágio anterior
 * ao lado. Puramente apresentacional — os números vêm agregados da API.
 */
export function FunnelChart({ summary }: { summary: FunnelSummary }) {
  const top = summary.stages[0]?.count ?? 0

  return (
    <div className="space-y-3">
      {summary.stages.map((stage, i) => {
        const prev = i > 0 ? summary.stages[i - 1].count : stage.count
        const stepRate = prev > 0 ? stage.count / prev : 0
        const width = top > 0 ? Math.max((stage.count / top) * 100, stage.count > 0 ? 4 : 0) : 0
        return (
          <div key={stage.key}>
            <div className="mb-1 flex items-baseline justify-between text-sm">
              <span className="font-medium text-foreground">{stage.label}</span>
              <span className="text-texto-suave">
                <strong className="text-foreground">{stage.count.toLocaleString('pt-BR')}</strong>
                {i > 0 && <span className="ml-2 text-xs">({pct(stepRate)} do passo anterior)</span>}
              </span>
            </div>
            <div className="h-7 overflow-hidden rounded-md bg-creme">
              <div
                className="flex h-full items-center rounded-md bg-vinho/80 px-2 text-xs text-creme transition-all"
                style={{ width: `${width}%` }}
              />
            </div>
          </div>
        )
      })}
    </div>
  )
}

/** Cartões de destaque do funil: conversão ponta-a-ponta e GMV do período. */
export function FunnelHeadline({ summary }: { summary: FunnelSummary }) {
  const cards = [
    {
      label: 'Conversão (visita → pedido)',
      value: pct(summary.conversion),
      hint: `nos últimos ${summary.days} dias`,
    },
    {
      label: 'Receita no período',
      value: formatCurrency(summary.gmv),
      hint: 'pedidos não cancelados',
    },
  ]
  return (
    <div className="grid grid-cols-2 gap-4">
      {cards.map((c) => (
        <div key={c.label} className="rounded-xl border border-border bg-background p-5">
          <p className="text-sm text-texto-suave">{c.label}</p>
          <p className="mt-1 font-heading text-2xl text-bordo">{c.value}</p>
          <p className="text-xs text-texto-suave">{c.hint}</p>
        </div>
      ))}
    </div>
  )
}
