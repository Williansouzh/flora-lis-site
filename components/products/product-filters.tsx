'use client'

import { useRouter, usePathname, useSearchParams } from 'next/navigation'
import { useCallback } from 'react'
import { Search } from 'lucide-react'
import { cn } from '@/lib/utils'
import { CATEGORY_LABELS, PRODUCT_CATEGORIES } from '@/lib/constants'

/**
 * Filtros do catálogo controlados pela URL (?categoria=&busca=).
 * Manter o estado na URL torna os filtros compartilháveis e preserva
 * o histórico de navegação — preferível a estado local aqui.
 */
export function ProductFilters() {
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

  return (
    <div className="flex flex-col gap-4">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <input
          type="search"
          defaultValue={activeSearch}
          placeholder="Buscar flores, buquês, presentes..."
          aria-label="Buscar produtos"
          onChange={(e) => setParam('busca', e.target.value)}
          className="h-11 w-full rounded-full border border-input bg-card pl-10 pr-4 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
      </div>

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Categorias">
        <CategoryChip
          label="Todos"
          active={activeCategory === ''}
          onClick={() => setParam('categoria', '')}
        />
        {PRODUCT_CATEGORIES.map((cat) => (
          <CategoryChip
            key={cat}
            label={CATEGORY_LABELS[cat]}
            active={activeCategory === cat}
            onClick={() => setParam('categoria', cat)}
          />
        ))}
      </div>
    </div>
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
        'rounded-full border px-4 py-1.5 text-sm font-medium transition-colors',
        active
          ? 'border-vinho bg-vinho text-primary-foreground'
          : 'border-border bg-card text-foreground hover:border-vinho/40',
      )}
    >
      {label}
    </button>
  )
}
