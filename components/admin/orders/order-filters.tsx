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
    <section className="rounded-md border border-border bg-card p-3">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
      <div className="relative min-w-0 flex-1">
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
        className="w-full sm:w-44"
      >
        <option value="todos">{tf('allStatuses')}</option>
        {ORDER_STATUSES.map((s) => (
          <option key={s} value={s}>
            {t(`status.${s}`)}
          </option>
        ))}
      </NativeSelect>

      {/* Faixa de valor total do pedido (reais). */}
      <div className="flex items-center gap-2 sm:w-auto">
        <Input
          aria-label={tf('minLabel')}
          inputMode="numeric"
          placeholder={tf('minPlaceholder')}
          value={minReais}
          onChange={(e) => onMinReais(e.target.value)}
          className="w-full min-w-0 sm:w-24"
        />
        <span className="text-texto-suave">–</span>
        <Input
          aria-label={tf('maxLabel')}
          inputMode="numeric"
          placeholder={tf('maxPlaceholder')}
          value={maxReais}
          onChange={(e) => onMaxReais(e.target.value)}
          className="w-full min-w-0 sm:w-24"
        />
      </div>

      {/* Toggle card/lista. Agrupado como um só controle segmentado. */}
      <div
        className="inline-flex self-start overflow-hidden rounded-md border border-border lg:ml-auto"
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
    </section>
  )
}
