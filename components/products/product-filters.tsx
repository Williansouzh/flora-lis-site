'use client'

import { useRouter, usePathname, useSearchParams } from 'next/navigation'
import { useCallback, useEffect, useState } from 'react'
import { Search } from 'lucide-react'
import { cn } from '@/lib/utils'
import { PRODUCT_CATEGORIES } from '@/lib/constants'
import type { Labels } from '@/lib/i18n/server-labels'
import type { ProductCategory } from '@/types/product'

/**
 * Filtros do catálogo controlados pela URL (?categoria=&busca=).
 * Manter o estado na URL torna os filtros compartilháveis e preserva
 * o histórico de navegação — preferível a estado local aqui.
 */
export function ProductFilters({
  categoryLabels,
  labels,
}: {
  /* Resolvidos no servidor — ver `lib/i18n/server-labels`. */
  categoryLabels: Labels<ProductCategory>
  /** Idem: este é um client component e não pode chamar `useTranslations`. */
  labels: Labels<'searchPlaceholder' | 'search' | 'categories' | 'min' | 'max'>
}) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()

  const activeCategory = searchParams.get('categoria') ?? ''
  const activeSearch = searchParams.get('busca') ?? ''

  const setParam = useCallback(
    (key: string, value: string) => {
      const params = new URLSearchParams(searchParams.toString())
      if (value) params.set(key, value)
      else params.delete(key)
      router.push(`${pathname}?${params.toString()}`)
    },
    [router, pathname, searchParams],
  )

  // Busca e preço em estado local com debounce: evita navegar a cada tecla
  // no teclado mobile e usa replace para não poluir o histórico do Voltar.
  const [searchText, setSearchText] = useState(activeSearch)
  const [minPrice, setMinPrice] = useState(searchParams.get('min') ?? '')
  const [maxPrice, setMaxPrice] = useState(searchParams.get('max') ?? '')

  useEffect(() => {
    const t = setTimeout(() => {
      const params = new URLSearchParams(searchParams.toString())
      const apply = (key: string, val: string) =>
        val.trim() ? params.set(key, val.trim()) : params.delete(key)
      apply('busca', searchText)
      apply('min', minPrice)
      apply('max', maxPrice)
      const next = params.toString()
      if (next !== searchParams.toString()) {
        router.replace(next ? `${pathname}?${next}` : pathname)
      }
    }, 350)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchText, minPrice, maxPrice])

  return (
    <div className="flex flex-col gap-4">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <input
          type="search"
          value={searchText}
          placeholder={labels.searchPlaceholder}
          aria-label={labels.search}
          onChange={(e) => setSearchText(e.target.value)}
          className="h-11 w-full rounded-full border border-input bg-card pl-10 pr-4 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
        />
      </div>

      <div
        className="-mx-4 flex flex-nowrap gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0 [&::-webkit-scrollbar]:hidden"
        role="tablist"
        aria-label={labels.categories}
      >
        <CategoryChip
          label="Todos"
          active={activeCategory === ''}
          onClick={() => setParam('categoria', '')}
        />
        {PRODUCT_CATEGORIES.map((cat) => (
          <CategoryChip
            key={cat}
            label={categoryLabels[cat]}
            active={activeCategory === cat}
            onClick={() => setParam('categoria', cat)}
          />
        ))}
      </div>

      <fieldset className="flex min-w-0 flex-nowrap items-end gap-3">
        <legend className="mb-2 w-full text-xs font-medium uppercase tracking-wider text-muted-foreground">
          Faixa de preço
        </legend>
        <PriceInput
          label={labels.min}
          value={minPrice}
          onChange={setMinPrice}
          placeholder="0"
        />
        <span className="pb-3 text-muted-foreground" aria-hidden>—</span>
        <PriceInput
          label={labels.max}
          value={maxPrice}
          onChange={setMaxPrice}
          placeholder="500"
        />
        {(minPrice || maxPrice) && (
          <button
            type="button"
            onClick={() => {
              setMinPrice('')
              setMaxPrice('')
            }}
            className="inline-flex min-h-11 shrink-0 items-center px-1 text-sm text-muted-foreground underline underline-offset-2 hover:text-vinho"
          >
            Limpar
          </button>
        )}
      </fieldset>
    </div>
  )
}

/** Campo de valor em reais (inteiros). O `min` do backend é em centavos. */
function PriceInput({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  placeholder: string
}) {
  return (
    <label className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-none">
      <span className="text-nano uppercase tracking-wider text-muted-foreground">
        {label}
      </span>
      <span className="relative block">
        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
          R$
        </span>
        <input
          type="number"
          min={0}
          inputMode="numeric"
          value={value}
          placeholder={placeholder}
          aria-label={`Preço ${label.toLowerCase()}`}
          onChange={(e) => onChange(e.target.value)}
          className="h-11 w-full rounded-lg sm:w-28 border border-input bg-card pl-9 pr-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
        />
      </span>
    </label>
  )
}

function CategoryChip({
  label,
  active,
  onClick,
}: {
  label: string
  active: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={cn(
        'min-h-11 shrink-0 rounded-full border px-4 py-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:min-h-0 sm:py-1.5',
        active
          ? 'border-vinho bg-vinho text-primary-foreground'
          : 'border-border bg-card text-foreground hover:border-vinho/40',
      )}
    >
      {label}
    </button>
  )
}
