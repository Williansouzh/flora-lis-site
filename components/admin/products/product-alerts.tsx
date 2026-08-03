import { Boxes, CalendarClock } from 'lucide-react'
import { plural } from '@/lib/utils/format'
import type { ExpiringLot } from './use-products-manager'

export function ProductAlerts({ lowStockCount, expiringLots }: { lowStockCount: number; expiringLots: ExpiringLot[] }) {
  const expiringUnits = expiringLots.reduce((sum, lot) => sum + lot.quantity, 0)
  return <>
    {lowStockCount > 0 && <div className="flex items-center gap-2 rounded-lg border border-dourado/40 bg-dourado/10 px-4 py-3 text-sm text-bordo">
      <Boxes className="size-4 shrink-0" /><span>{plural(lowStockCount, 'produto')} com <strong>estoque baixo</strong> — revise a reposição.</span>
    </div>}
    {expiringLots.length > 0 && <div className="flex items-center gap-2 rounded-lg border border-vinho/30 bg-vinho/5 px-4 py-3 text-sm text-bordo">
      <CalendarClock className="size-4 shrink-0" /><span>
        {plural(expiringUnits, 'unidade')} em {plural(expiringLots.length, 'lote')} <strong>vencem nos próximos 7 dias</strong>
        {' — '}{expiringLots.slice(0, 3).map((lot) => lot.productName).join(', ')}{expiringLots.length > 3 ? '…' : '.'}
      </span>
    </div>}
  </>
}
