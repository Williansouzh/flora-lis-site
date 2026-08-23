'use client'

import dynamic from 'next/dynamic'
import { useTranslations } from 'next-intl'
import { Skeleton, SkeletonGroup } from '@/components/ui/skeleton'
import type { DailyRevenuePoint } from '@/lib/repositories/metrics.repository.api'

/**
 * Carregamento tardio do gráfico de faturamento.
 *
 * A recharts sozinha pesa ~99 KB gzip — 18% de todo o JS exclusivo do painel —
 * e é usada por UMA rota. No first load do dashboard ela atrasava a tela
 * inteira: os cartões de indicadores, que respondem à pergunta que o lojista
 * realmente abre o painel para fazer ("vendi quanto hoje?"), esperavam a
 * biblioteca de gráficos terminar de baixar.
 *
 * `ssr: false` porque o gráfico não é conteúdo indexável nem faz sentido no
 * HTML inicial: é visualização de dado que o servidor já enviou nos cartões.
 * O esqueleto ocupa exatamente a altura final (220px), então nada pula quando
 * o gráfico chega.
 */
const RevenueChart = dynamic(
  () => import('./revenue-chart').then((mod) => mod.RevenueChart),
  {
    ssr: false,
    loading: () => (
      <SkeletonGroup label="{ts('loadingChart')}">
        <Skeleton height="220px" radius="8px" />
      </SkeletonGroup>
    ),
  },
)

export function RevenueChartLazy({ data }: { data: DailyRevenuePoint[] }) {
  const ts = useTranslations('admin.shell')
  return <RevenueChart data={data} />
}
