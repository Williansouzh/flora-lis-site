'use client'

import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts'
import type { DailyRevenuePoint } from '@/lib/repositories/metrics.repository.api'

function formatBRL(cents: number) {
  return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

function formatDate(iso: string) {
  const [, m, d] = iso.split('-')
  return `${d}/${m}`
}

export function RevenueChart({ data }: { data: DailyRevenuePoint[] }) {
  return (
    <ResponsiveContainer width="100%" height={220}>
      <AreaChart data={data} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id="revenueGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="#7a2e3d" stopOpacity={0.3} />
            <stop offset="95%" stopColor="#7a2e3d" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="#ecddcf" />
        <XAxis
          dataKey="date"
          tickFormatter={formatDate}
          tick={{ fontSize: 11, fill: '#7a6a5f' }}
          tickLine={false}
          axisLine={false}
          interval="preserveStartEnd"
        />
        <YAxis
          tickFormatter={(v) => `R$${(v / 100).toFixed(0)}`}
          tick={{ fontSize: 11, fill: '#7a6a5f' }}
          tickLine={false}
          axisLine={false}
          width={56}
        />
        <Tooltip
          formatter={(value) => [typeof value === 'number' ? formatBRL(value) : value, 'Faturamento']}
          labelFormatter={(label) => {
            if (typeof label !== 'string') return String(label)
            const [y, m, d] = label.split('-')
            return `${d}/${m}/${y}`
          }}
          contentStyle={{
            background: '#fbf6f2',
            border: '1px solid #ecddcf',
            borderRadius: 8,
            fontSize: 13,
          }}
        />
        <Area
          type="monotone"
          dataKey="revenue"
          stroke="#7a2e3d"
          strokeWidth={2}
          fill="url(#revenueGrad)"
          dot={false}
          activeDot={{ r: 4, fill: '#7a2e3d' }}
        />
      </AreaChart>
    </ResponsiveContainer>
  )
}
