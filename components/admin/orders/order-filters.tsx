import { LayoutGrid, List as ListIcon, Search } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/select'
import { ORDER_STATUSES, type OrderStatus } from '@/types/order'
import { changeView, type ViewMode } from './view-mode'
import { useTranslations } from 'next-intl'

/** Toolbar da listagem: busca, status, faixa de valor e o toggle card/lista. */
export function OrderFilters({
  search,
  onSearch,
  statusFilter,
  onStatusFilter,
  minReais,
  onMinReais,
  maxReais,
  onMaxReais,
  view,
}: {
  search: string
  onSearch: (value: string) => void
  statusFilter: OrderStatus | 'todos'
  onStatusFilter: (value: OrderStatus | 'todos') => void
  minReais: string
  onMinReais: (value: string) => void
  maxReais: string
  onMaxReais: (value: string) => void
  view: ViewMode
}) {
  const t = useTranslations('orders')
  const tf = useTranslations('admin.orders.filters')
  return (
    <div className="flex flex-wrap items-center gap-3">
      <div className="relative flex-1 min-w-48">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-texto-suave" />
        <Input
          aria-label={tf('searchLabel')}
          placeholder={tf('searchPlaceholder')}
          value={search}
          onChange={(e) => onSearch(e.target.value)}
          className="pl-9"
        />
      </div>

      <NativeSelect
        aria-label={tf('statusLabel')}
        value={statusFilter}
        onChange={(e) => onStatusFilter(e.target.value as OrderStatus | 'todos')}
        className="w-44"
      >
        <option value="todos">{tf('allStatuses')}</option>
        {ORDER_STATUSES.map((s) => (
          <option key={s} value={s}>
            {t(`status.${s}`)}
          </option>
        ))}
      </NativeSelect>

      {/* Faixa de valor total do pedido (reais). */}
      <div className="flex items-center gap-2">
        <Input
          aria-label={tf('minLabel')}
          inputMode="numeric"
          placeholder={tf('minPlaceholder')}
          value={minReais}
          onChange={(e) => onMinReais(e.target.value)}
          className="w-24"
        />
        <span className="text-texto-suave">–</span>
        <Input
          aria-label={tf('maxLabel')}
          inputMode="numeric"
          placeholder={tf('maxPlaceholder')}
          value={maxReais}
          onChange={(e) => onMaxReais(e.target.value)}
          className="w-24"
        />
      </div>

      {/* Toggle card/lista. Agrupado como um só controle segmentado. */}
      <div
        className="ml-auto inline-flex overflow-hidden rounded-lg border border-border"
        role="group"
        aria-label={tf('viewLabel')}
      >
        <button
          type="button"
          onClick={() => changeView('card')}
          aria-pressed={view === 'card'}
          title={tf('viewCards')}
          className={cn(
            'flex size-9 items-center justify-center transition-colors',
            view === 'card'
              ? 'bg-vinho text-primary-foreground'
              : 'text-texto-suave hover:bg-creme',
          )}
        >
          <LayoutGrid className="size-4" strokeWidth={1.5} />
        </button>
        <button
          type="button"
          onClick={() => changeView('lista')}
          aria-pressed={view === 'lista'}
          title={tf('viewList')}
          className={cn(
            'flex size-9 items-center justify-center border-l border-border transition-colors',
            view === 'lista'
              ? 'bg-vinho text-primary-foreground'
              : 'text-texto-suave hover:bg-creme',
          )}
        >
          <ListIcon className="size-4" strokeWidth={1.5} />
        </button>
      </div>
    </div>
  )
}
