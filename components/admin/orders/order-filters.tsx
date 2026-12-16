import { useState } from 'react'
import { LayoutGrid, List as ListIcon, Search, SlidersHorizontal } from 'lucide-react'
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
  const [filtersOpen, setFiltersOpen] = useState(false)
  const activeCount =
    (statusFilter !== 'todos' ? 1 : 0) + (minReais ? 1 : 0) + (maxReais ? 1 : 0)

  return (
    <section className="rounded-md border border-border bg-card p-3">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
      <div className="flex items-center gap-2 lg:flex-1">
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
        <button
          type="button"
          onClick={() => setFiltersOpen((v) => !v)}
          aria-expanded={filtersOpen}
          className={cn(
            'inline-flex h-11 shrink-0 items-center gap-1.5 rounded-lg border px-3 text-sm font-medium transition-colors lg:hidden',
            filtersOpen || activeCount > 0
              ? 'border-vinho bg-vinho/5 text-vinho'
              : 'border-border bg-card text-foreground',
          )}
        >
          <SlidersHorizontal className="size-4" />
          <span>{tf('button')}</span>
          {activeCount > 0 && (
            <span className="grid size-5 place-items-center rounded-full bg-vinho text-[11px] font-semibold text-primary-foreground">
              {activeCount}
            </span>
          )}
        </button>
      </div>

      <div className={cn('flex-col gap-3 sm:flex-row sm:items-center lg:flex', filtersOpen ? 'flex' : 'hidden')}>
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
          inputMode="decimal"
          placeholder={tf('minPlaceholder')}
          value={minReais}
          onChange={(e) => onMinReais(e.target.value)}
          className="w-full min-w-0 sm:w-24"
        />
        <span className="text-texto-suave">–</span>
        <Input
          aria-label={tf('maxLabel')}
          inputMode="decimal"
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
            'flex size-11 items-center justify-center transition-colors sm:size-9',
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
            'flex size-11 items-center justify-center border-l border-border transition-colors sm:size-9',
            view === 'lista'
              ? 'bg-vinho text-primary-foreground'
              : 'text-texto-suave hover:bg-creme',
          )}
        >
          <ListIcon className="size-4" strokeWidth={1.5} />
        </button>
      </div>
      </div>
      </div>
    </section>
  )
}
