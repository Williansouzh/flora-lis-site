import { useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import type { Product } from '@/types/product'
import { useTranslations } from 'next-intl'

export function ToggleRow({ label, checked, onChange }: {
  label: string; checked: boolean; onChange: (value: boolean) => void
}) {
  const t = useTranslations('admin.campaigns')
  return <label className="flex cursor-pointer items-center justify-between gap-4 text-sm text-foreground">
    <span>{label}</span>
    <button type="button" role="switch" aria-checked={checked} aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn('relative h-6 w-11 shrink-0 rounded-full transition-colors', checked ? 'bg-vinho' : 'bg-border')}>
      <span className={cn('absolute top-0.5 size-5 rounded-full bg-white transition-transform',
        checked ? 'translate-x-[1.375rem]' : 'translate-x-0.5')} />
    </button>
  </label>
}

export function ProductPicker({ products, selected, onChange }: {
  products: Product[]; selected: string[]; onChange: (ids: string[]) => void
}) {
  const t = useTranslations('admin.campaigns')
  const [query, setQuery] = useState('')
  const selectedSet = useMemo(() => new Set(selected), [selected])
  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase()
    return normalized ? products.filter((product) => product.name.toLowerCase().includes(normalized)) : products
  }, [products, query])
  function toggle(id: string) {
    onChange(selectedSet.has(id) ? selected.filter((selectedId) => selectedId !== id) : [...selected, id])
  }
  return <div>
    <Label>Produtos da coleção ({selected.length} selecionado(s))</Label>
    <div className="relative mt-1">
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-texto-suave" />
      <Input value={query} onChange={(event) => setQuery(event.target.value)}
        placeholder={t('search.placeholder')} aria-label={t('search.label')} className="pl-9" />
    </div>
    <div className="mt-2 max-h-64 space-y-1 overflow-y-auto rounded-lg border border-border p-2">
      {filtered.length === 0 ? <p className="p-2 text-sm text-texto-suave">{t('search.empty')}</p> :
        filtered.map((product) => {
          const selectedProduct = selectedSet.has(product.id)
          return <button key={product.id} type="button" onClick={() => toggle(product.id)}
            aria-pressed={selectedProduct}
            className={cn('flex w-full items-center gap-3 rounded-md px-2 py-1.5 text-left text-sm transition-colors',
              selectedProduct ? 'bg-rosa-suave/50' : 'hover:bg-muted')}>
            <span className={cn('grid size-4 shrink-0 place-items-center rounded border',
              selectedProduct ? 'border-vinho bg-vinho text-white' : 'border-border')} aria-hidden>
              {selectedProduct && '✓'}
            </span>
            <span className="min-w-0 flex-1 truncate">{product.name}</span>
            {!product.isActive && <span className="text-xs text-texto-suave">inativo</span>}
          </button>
        })}
    </div>
  </div>
}
