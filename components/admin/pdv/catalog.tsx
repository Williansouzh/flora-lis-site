'use client'

import { useState, type RefObject } from 'react'
import Image from 'next/image'
import { ChevronLeft, ChevronRight, Plus, Search, X } from 'lucide-react'
import { formatCurrency } from '@/lib/utils/format'
import { usePdvStore } from '@/stores/pdv-store'
import { PRODUCT_CATEGORIES, type Product } from '@/types/product'
import { availableOf, isSoldOut } from '@/lib/product-availability'
import { useTranslations } from 'next-intl'

/*
 * O PDV mantinha a própria cópia dos rótulos de categoria, que já viviam em
 * `types/product`. Duas listas para o mesmo enum divergem no primeiro rename;
 * agora os valores vêm do enum e os rótulos do catálogo compartilhado.
 */
const CATEGORY_FILTERS = ['todos', ...PRODUCT_CATEGORIES] as const

export function SearchBar({ inputRef }: { inputRef: RefObject<HTMLInputElement | null> }) {
  const t = useTranslations('admin.pdv')
  const value = usePdvStore((s) => s.searchQuery)
  const setValue = usePdvStore((s) => s.setSearchQuery)
  return (
    <div className="relative">
      <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-neutral-400" />
      <input
        ref={inputRef}
        value={value}
        onChange={(event) => setValue(event.target.value)}
        placeholder={t('search.placeholder')}
        aria-label={t('search.label')}
        className="h-12 w-full rounded-[var(--radius-lg)] border border-neutral-200 bg-white pl-12 pr-14 text-base font-medium shadow-sm outline-none transition focus:border-[var(--color-primary)] focus:ring-2 focus:ring-[color-mix(in_srgb,var(--color-primary)_20%,transparent)] sm:pr-20 sm:text-sm"
      />
      <div className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-2">
        {value && (
          <button type="button" onClick={() => setValue('')} aria-label={t('search.clear')} className="grid size-10 place-items-center rounded-full hover:bg-neutral-100">
            <X className="size-4" />
          </button>
        )}
        {!value && <kbd className="hidden rounded border border-neutral-200 bg-neutral-50 px-2 py-0.5 text-xs text-neutral-500 lg:inline">/</kbd>}
      </div>
    </div>
  )
}

export function CategoryPills({ onChange }: { onChange?: () => void }) {
  const t = useTranslations('admin.pdv')
  const tc = useTranslations('products')
  const selected = usePdvStore((s) => s.selectedCategory)
  const setSelected = usePdvStore((s) => s.setSelectedCategory)
  return (
    <div className="flex gap-2 overflow-x-auto pb-1" aria-label={t('catalog.categories')}>
      {CATEGORY_FILTERS.map((value) => (
        <button
          key={value}
          type="button"
          aria-pressed={selected === value}
          onClick={() => {
            setSelected(value)
            onChange?.()
          }}
          className={`h-10 shrink-0 rounded-full px-4 text-sm font-semibold transition active:scale-[.98] ${
            selected === value
              ? 'bg-[var(--color-primary)] text-white shadow-sm'
              : 'border border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-50'
          }`}
        >
          {value === 'todos' ? t('catalog.all') : tc(`categories.${value}`)}
        </button>
      ))}
    </div>
  )
}

function StockIndicator({ stock, out }: { stock: number; out: boolean }) {
  const t = useTranslations('admin.pdv')
  const tone = out ? 'bg-neutral-400' : stock <= 5 ? 'bg-[#d4a373]' : 'bg-[#2d6a4f]'
  const label = t('catalog.stockDetail', {
    state: out ? 'out' : stock <= 5 ? 'last' : 'available',
    stock,
  })
  return (
    <span className="inline-flex items-center gap-1.5" title={label}>
      <span className={`size-1.5 rounded-full ${tone}`} aria-hidden="true" />
      <span className="text-xs text-neutral-500">{out
          ? t('catalog.soldOut')
          : stock <= 5
            ? t('catalog.lastUnits')
            : t('catalog.available')}</span>
    </span>
  )
}

export function ProductCard({
  product,
  shortcut,
}: {
  product: Product
  shortcut?: number
}) {
  const t = useTranslations('admin.pdv')
  const tc = useTranslations('products')
  const addProduct = usePdvStore((s) => s.addProduct)
  const [pulse, setPulse] = useState(false)
  const [flying, setFlying] = useState(false)
  const out = isSoldOut(product)
  const price = product.discountPrice ?? product.price
  const activeVariants = (product.variants ?? []).filter(
    (variant) => variant.isActive !== false,
  )

  const add = (variantLabel: string | null = null, variantPrice = price) => {
    addProduct(product, variantLabel, variantPrice)
    setPulse(true)
    setFlying(true)
    window.setTimeout(() => setPulse(false), 150)
    window.setTimeout(() => setFlying(false), 420)
  }

  return (
    <article className={`group relative overflow-visible rounded-[var(--radius-md)] border border-neutral-100 bg-white shadow-sm transition duration-300 hover:shadow-lg ${out ? 'grayscale opacity-50' : ''} ${pulse ? 'scale-[1.02]' : ''}`}>
      <div className="relative aspect-[4/5] overflow-hidden rounded-t-[var(--radius-md)] bg-neutral-100">
        <Image src={product.images[0] || '/placeholder.svg'} alt={product.name} fill sizes="(max-width: 768px) 50vw, 260px" className="object-cover transition-transform duration-[600ms] ease-out group-hover:scale-[1.03]" />
        {shortcut && (
          <span className="absolute left-2.5 top-2.5 z-20 hidden size-6 place-items-center rounded-full border border-white/60 bg-black/25 text-[11px] font-medium text-white backdrop-blur-sm lg:grid">
            {shortcut}
          </span>
        )}
        <span className="absolute right-2.5 top-2.5 z-20 rounded-full bg-white/85 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-neutral-700 backdrop-blur-sm">
          {tc(`categories.${product.category}`)}
        </span>
        {out && <div className="absolute inset-0 grid place-items-center bg-black/55 text-sm font-extrabold tracking-widest text-white">{t('catalog.soldOutBadge')}</div>}
        {flying && <div className="pointer-events-none absolute inset-4 z-30 rounded-full bg-[var(--color-primary)]/70 animate-[pdv-fly_.4s_ease-in_forwards]" />}
      </div>
      <div className="flex min-h-36 flex-col gap-1.5 p-3 sm:min-h-40 sm:p-4">
        <h3 className="line-clamp-2 min-h-10 font-heading text-sm font-semibold leading-5 text-neutral-900">{product.name}</h3>
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
          <p className="text-sm font-bold tabular-nums text-[var(--color-primary)] sm:text-base">{formatCurrency(price)}</p>
          <StockIndicator stock={availableOf(product)} out={out} />
        </div>
        {!out && (
          activeVariants.length ? (
            <div className="mt-auto grid grid-cols-1 gap-1.5 pt-2 sm:grid-cols-2 sm:pt-3">
              {activeVariants
                .slice(0, 4)
                .map((variant) => (
                  <button key={variant.id ?? variant.label} type="button" onClick={() => add(variant.label, variant.price)} className="min-h-10 truncate rounded-[var(--radius-md)] bg-[var(--color-primary)] px-2 text-xs font-semibold text-white transition-colors duration-300 group-hover:bg-[#c9974d] active:scale-[.98] sm:min-h-12" aria-label={t('catalog.addProduct', {
                    product: product.name,
                    variant: variant.label,
                  })}>
                    <Plus className="mr-1 inline size-3.5" />{variant.label}
                  </button>
                ))}
            </div>
          ) : (
            <button type="button" onClick={() => add()} className="mt-auto flex min-h-11 w-full items-center justify-center gap-1.5 rounded-[var(--radius-md)] bg-[var(--color-primary)] px-2 py-2.5 text-sm font-semibold text-white transition-colors duration-300 group-hover:bg-[#c9974d] active:scale-[.98] sm:min-h-12 sm:gap-2 sm:py-3 sm:text-base">
              <Plus className="size-4" /> {t('catalog.add')}
            </button>
          )
        )}
      </div>
    </article>
  )
}

export function ProductGrid({
  products,
  page,
  pages,
  total,
  onPageChange,
  loading = false,
}: {
  products: Product[]
  page: number
  pages: number
  total: number
  onPageChange: (page: number) => void
  loading?: boolean
}) {
  const t = useTranslations('admin.pdv')
  return (
    <>
      <div className={`grid grid-cols-2 gap-3 transition-opacity sm:gap-5 xl:grid-cols-3 ${loading ? 'opacity-50' : ''}`} aria-busy={loading}>
        {products.map((product, index) => <ProductCard key={product.id} product={product} shortcut={index < 9 ? index + 1 : undefined} />)}
        {!products.length && !loading && <div className="col-span-full rounded-2xl border border-dashed border-neutral-300 bg-white py-16 text-center text-sm text-neutral-500">{t('catalog.empty')}</div>}
      </div>
      {total > 0 && (
        <nav className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-neutral-200 bg-white px-4 py-3" aria-label={t('catalog.pagination')}>
          <p className="text-sm text-neutral-500">{total} {total === 1 ? 'produto' : 'produtos'} · Página {page} de {Math.max(pages, 1)}</p>
          <div className="flex gap-2">
            <button type="button" disabled={page <= 1 || loading} onClick={() => onPageChange(page - 1)} className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-neutral-200 px-3 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-40"><ChevronLeft className="size-4" /> {t('catalog.previous')}</button>
            <button type="button" disabled={page >= pages || loading} onClick={() => onPageChange(page + 1)} className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-neutral-200 px-3 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-40">{t('catalog.next')} <ChevronRight className="size-4" /></button>
          </div>
        </nav>
      )}
    </>
  )
}
