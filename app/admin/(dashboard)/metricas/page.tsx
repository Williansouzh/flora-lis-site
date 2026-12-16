import Link from 'next/link'
import { getTranslations } from 'next-intl/server'
import { metricsRepository } from '@/lib/repositories'
import { FunnelChart, FunnelHeadline } from '@/components/admin/funnel-chart'
import { ReportDashboard } from '@/components/admin/report-dashboard'
import { AdminPageHeader } from '@/components/admin/admin-page-header'

export const dynamic = 'force-dynamic'

const RANGES = [7, 30, 90] as const

export default async function AdminMetricsPage({
  searchParams,
}: {
  searchParams: Promise<{ days?: string }>
}) {
  const tp = await getTranslations('admin.shell.pages.metrics')
  const { days: daysParam } = await searchParams
  const days = RANGES.includes(Number(daysParam) as (typeof RANGES)[number])
    ? Number(daysParam)
    : 30

  const [summary, metrics] = await Promise.all([
    metricsRepository.getFunnel(days).catch(() => null),
    metricsRepository.getOverview(days).catch(() => null),
  ])

  return (
    <div className="space-y-8">
      <AdminPageHeader title={tp('eyebrow')} description="Vendas, rentabilidade, produtos e conversão em uma visão gerencial." action={
        <nav className="flex gap-1" aria-label="Período">
          {RANGES.map((r) => (
            <Link
              key={r}
              href={`/admin/metricas?days=${r}`}
              className={`inline-flex min-h-10 items-center rounded-md px-3 text-sm transition-colors sm:min-h-0 sm:py-1.5 ${
                r === days
                  ? 'bg-vinho text-creme'
                  : 'border border-border text-texto-suave hover:border-vinho'
              }`}
            >
              {r} dias
            </Link>
          ))}
        </nav>
      } />

      {!summary || !metrics ? (
        <p className="rounded-xl border border-border bg-background p-6 text-texto-suave">
          Não foi possível carregar as métricas agora. Tente novamente em
          instantes.
        </p>
      ) : (
        <>
          <ReportDashboard metrics={metrics} days={days} />
          <FunnelHeadline summary={summary} />
          <section className="rounded-xl border border-border bg-background p-6">
            <h2 className="mb-4 font-heading text-xl text-bordo">
              {tp('funnel')}
            </h2>
            <FunnelChart summary={summary} />
            <p className="mt-4 text-xs text-texto-suave">
              Visitas a produto, adições ao carrinho e checkouts iniciados são
              eventos anônimos e agregados da vitrine (sem dados pessoais).
              “Pedidos criados” vem dos pedidos reais da loja.
            </p>
          </section>
        </>
      )}
    </div>
  )
}
