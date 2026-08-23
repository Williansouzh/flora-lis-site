import { Badge } from '@/components/ui/badge'
import { useTranslations } from 'next-intl'
import { formatCurrency, formatDateShort, formatDateTime } from '@/lib/utils/format'
import { daysUntil, MOVEMENT_LABELS, MOVEMENT_VARIANTS, type StockLot, type StockMovement } from './stock-model'

export function ExpiryBadge({ expiresAt }: { expiresAt: string | null }) {
  const tx = useTranslations('admin.products')
  if (!expiresAt) return <Badge variant="esgotado">{tx('stock.noExpiry')}</Badge>
  const days = daysUntil(expiresAt)
  if (days < 0) return <Badge variant="esgotado">{tx('stock.expired')}</Badge>
  return <Badge variant={days <= 3 ? 'vinho' : 'dourado'}>Vence em {days}d</Badge>
}

export function StockHistory({ lots, movements, isLoading }: {
  lots: StockLot[]; movements: StockMovement[]; isLoading: boolean
}) {
  const tx = useTranslations('admin.products')
  const activeLots = lots.filter((lot) => lot.quantity > 0)
  return <>
    <div><h3 className="mb-2 font-medium text-foreground">{tx('stock.activeLots')}</h3>
      {isLoading ? <Loading /> : activeLots.length === 0
        ? <p className="text-sm text-texto-suave">{tx('stock.noLots')}</p>
        : <ul className="space-y-2">{activeLots.map((lot) => <li key={lot.id}
          className="flex items-center justify-between gap-3 rounded-md border border-border px-3 py-2 text-sm">
          <div className="min-w-0"><div className="flex items-center gap-2"><ExpiryBadge expiresAt={lot.expiresAt} />
            <span className="text-foreground">{lot.quantity} un.</span>
            {lot.cost != null && <span className="text-xs text-texto-suave">custo {formatCurrency(lot.cost)}</span>}</div>
            {lot.expiresAt && <p className="text-xs text-texto-suave">validade {formatDateShort(lot.expiresAt)}</p>}</div>
          <span className="shrink-0 text-right text-xs text-texto-suave">de {lot.initialQuantity}</span>
        </li>)}</ul>}
    </div>
    <div><h3 className="mb-2 font-medium text-foreground">{tx('stock.history')}</h3>
      {isLoading ? <Loading /> : movements.length === 0 ? <p className="text-sm text-texto-suave">{tx('stock.noMovements')}</p>
        : <ul className="max-h-64 space-y-2 overflow-y-auto pr-1">{movements.map((movement) => <li key={movement.id}
          className="flex items-center justify-between gap-3 rounded-md border border-border px-3 py-2 text-sm">
          <div className="min-w-0"><div className="flex items-center gap-2">
            <Badge variant={MOVEMENT_VARIANTS[movement.type]}>{MOVEMENT_LABELS[movement.type]}</Badge>
            <span className={movement.delta < 0 ? 'text-destructive' : 'text-foreground'}>{movement.delta > 0 ? `+${movement.delta}` : movement.delta}</span>
            <span className="text-texto-suave">→ {movement.resultingStock}</span></div>
            {movement.note && <p className="truncate text-xs text-texto-suave">{movement.note}</p>}</div>
          <div className="shrink-0 text-right text-xs text-texto-suave"><p>{formatDateTime(movement.createdAt)}</p><p>{movement.by}</p></div>
        </li>)}</ul>}
    </div>
  </>
}

function Loading() {
  const tx = useTranslations('admin.products')
  return <p className="text-sm text-texto-suave">{tx('stock.loading')}</p> }
