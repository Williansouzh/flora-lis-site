import { Boxes, CalendarClock } from 'lucide-react'
import { useTranslations } from 'next-intl'
import type { ExpiringLot } from './use-products-manager'

/**
 * Avisos de reposição e perecibilidade.
 *
 * As frases usam `t.rich`: a ênfase faz parte da mensagem (é o TRECHO que
 * importa — "estoque baixo", "vencem nos próximos 7 dias"), e onde ela cai
 * muda com o idioma. Montar a frase por concatenação prenderia a ordem das
 * palavras ao português; a marcação vive na mensagem e o componente que a
 * renderiza vive aqui, sem HTML no catálogo.
 */
export function ProductAlerts({
  lowStockCount,
  expiringLots,
}: {
  lowStockCount: number
  expiringLots: ExpiringLot[]
}) {
  const t = useTranslations('admin.products.alerts')
  const expiringUnits = expiringLots.reduce((sum, lot) => sum + lot.quantity, 0)
  const bold = (chunks: React.ReactNode) => <strong>{chunks}</strong>

  return (
    <>
      {lowStockCount > 0 && (
        <div className="flex items-center gap-2 rounded-lg border border-dourado/40 bg-dourado/10 px-4 py-3 text-sm text-bordo">
          <Boxes className="size-4 shrink-0" />
          <span>{t.rich('lowStock', { count: lowStockCount, b: bold })}</span>
        </div>
      )}
      {expiringLots.length > 0 && (
        <div className="flex items-center gap-2 rounded-lg border border-vinho/30 bg-vinho/5 px-4 py-3 text-sm text-bordo">
          <CalendarClock className="size-4 shrink-0" />
          <span>
            {t.rich('expiring', {
              units: expiringUnits,
              lots: expiringLots.length,
              names:
                expiringLots.slice(0, 3).map((lot) => lot.productName).join(', ') +
                (expiringLots.length > 3 ? '…' : '.'),
              b: bold,
            })}
          </span>
        </div>
      )}
    </>
  )
}
