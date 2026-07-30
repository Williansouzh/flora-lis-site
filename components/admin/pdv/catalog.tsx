'use client'

import { useEffect, useMemo, useState, type RefObject } from 'react'
import Image from 'next/image'
import { Plus, Search, X } from 'lucide-react'
import { formatCurrency } from '@/lib/utils/format'
import { usePdvStore } from '@/stores/pdv-store'
import type { Product } from '@/types/product'

const CATEGORIES = [
  ['todos', 'Todos'],
  ['buques', 'Buquês'],
  ['eventos', 'Arranjos'],
  ['cartoes', 'Cartões'],
  ['suculentas', 'Suculentas'],
  ['orquideas', 'Orquídeas'],
  ['promocoes', 'Promoções'],
] as const

export function SearchBar({ inputRef }: { inputRef: RefObject<HTMLInputElement | null> }) {
  const value = usePdvStore((s) => s.searchQuery)
  const setValue = usePdvStore((s) => s.setSearchQuery)
  return (
    <div className="relative">
      <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-neutral-400" />
      <input
        ref={inputRef}
        autoFocus
        value={value}
        onChange={(event) => setValue(event.target.value)}
        placeholder="Buscar produto ou código #123"
        aria-label="Buscar produto"
        className="h-12 w-full rounded-[var(--radius-lg)] border border-neutral-200 bg-white pl-12 pr-20 text-sm font-medium shadow-sm outline-none transition focus:border-[var(--color-primary)] focus:ring-2 focus:ring-[color-mix(in_srgb,var(--color-primary)_20%,transparent)]"
      />
      <div className="absolute right-3 top-1/2 flex -translate-y-1/2 items-center gap-2">
        {value && (
          <button type="button" onClick={() => setValue('')} aria-label="Limpar busca" className="grid size-8 place-items-center rounded-full hover:bg-neutral-100">
            <X className="size-4" />
          </button>
        )}
        {!value && <kbd className="rounded border border-neutral-200 bg-neutral-50 px-2 py-0.5 text-xs text-neutral-500">/</kbd>}
      </div>
    </div>
  )
}

export function CategoryPills() {
  const selected = usePdvStore((s) => s.selectedCategory)
  const setSelected = usePdvStore((s) => s.setSelectedCategory)
  return (
    <div className="flex gap-2 overflow-x-auto pb-1" aria-label="Categorias">
      {CATEGORIES.map(([value, label]) => (
        <button
          key={value}
          type="button"
          aria-pressed={selected === value}
          onClick={() => setSelected(value)}
          className={`h-10 shrink-0 rounded-full px-4 text-sm font-semibold transition active:scale-[.98] ${
            selected === value
              ? 'bg-[var(--color-primary)] text-white shadow-sm'
              : 'border border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-50'
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  )
}

export function ProductCard({
  product,
  shortcut,
}: {
  product: Product
  shortcut?: number
}) {
  const addProduct = usePdvStore((s) => s.addProduct)
  const [pulse, setPulse] = useState(false)
  const [flying, setFlying] = useState(false)
  const out = product.stock <= 0
  const price = product.discountPrice ?? product.price

  const add = (variantLabel: string | null = null, variantPrice = price) => {
    addProduct(product, variantLabel, variantPrice)
    setPulse(true)
    setFlying(true)
    window.setTimeout(() => setPulse(false), 150)
    window.setTimeout(() => setFlying(false), 420)
  }

  return (
    <article className={`group relative overflow-visible rounded-[var(--radius-md)] border border-neutral-100 bg-white shadow-sm transition duration-150 hover:shadow-md ${out ? 'grayscale opacity-50' : ''} ${pulse ? 'scale-[1.02]' : ''}`}>
      {shortcut && (
        <span className="absolute left-2 top-2 z-20 grid size-5 place-items-center rounded bg-black/70 text-[11px] font-bold text-white">
          {shortcut}
        </span>
      )}
      <div className="relative aspect-square overflow-hidden rounded-t-[var(--radius-md)] bg-neutral-100">
        <Image src={product.images[0] || '/placeholder.svg'} alt={product.name} fill sizes="(max-width: 768px) 50vw, 260px" className="object-cover transition duration-300 group-hover:scale-[1.03]" />
        {out && <div className="absolute inset-0 grid place-items-center bg-black/55 text-sm font-extrabold tracking-widest text-white">ESGOTADO</div>}
        {flying && <div className="pointer-events-none absolute inset-4 z-30 rounded-full bg-[var(--color-primary)]/70 animate-[pdv-fly_.4s_ease-in_forwards]" />}
      </div>
      <div className="flex min-h-44 flex-col p-3">
        <h3 className="line-clamp-2 min-h-10 font-sans text-sm font-semibold leading-5 text-neutral-900">{product.name}</h3>
        <p className="mt-1 text-base font-bold text-[var(--color-primary)]">{formatCurrency(price)}</p>
        <p className={`mt-0.5 text-xs ${product.stock <= 5 && !out ? 'font-semibold text-amber-700' : 'text-neutral-500'}`}>
          {out ? 'Sem estoque' : product.stock <= 5 ? `Só ${product.stock} unidades` : `${product.stock} em estoque`}
        </p>
        {!out && (
          product.variants?.length ? (
            <div className="mt-auto grid grid-cols-2 gap-1.5 pt-3">
              {product.variants.slice(0, 4).map((variant) => (
                <button key={variant.label} type="button" onClick={() => add(variant.label, variant.price)} className="min-h-12 rounded-[var(--radius-md)] bg-[var(--color-primary)] px-1 text-xs font-semibold text-white transition hover:brightness-110 active:scale-[.98]" aria-label={`Adicionar ${product.name}, ${variant.label}`}>
                  <Plus className="mr-1 inline size-3.5" />{variant.label}
                </button>
              ))}
            </div>
          ) : (
            <button type="button" onClick={() => add()} className="mt-auto flex min-h-12 w-full items-center justify-center gap-2 rounded-[var(--radius-md)] bg-[var(--color-primary)] px-2 py-3 font-semibold text-white transition hover:brightness-110 active:scale-[.98]">
              <Plus className="size-4" /> Adicionar
            </button>
          )
        )}
      </div>
    </article>
  )
}

export function useFilteredProducts(products: Product[]) {
  const query = usePdvStore((s) => s.searchQuery)
  const category = usePdvStore((s) => s.selectedCategory)
  const [debounced, setDebounced] = useState(query)
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(query), 100)
    return () => window.clearTimeout(timer)
  }, [query])
  return useMemo(() => {
    const q = debounced.trim().toLowerCase().replace(/^#/, '')
    return products
      .filter((p) => p.isActive)
      .filter((p) => {
        if (category === 'todos') return true
        if (category === 'promocoes') return p.discountPrice != null
        if (category === 'suculentas') return /suculenta/i.test(p.name)
        if (category === 'orquideas') return /orquídea|orquidea/i.test(p.name)
        return p.category === category
      })
      .filter((p) =>
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q) ||
        p.slug.includes(q) ||
        p.sku?.toLowerCase() === q ||
        p.barcode === q,
      )
      .slice(0, 60)
  }, [products, debounced, category])
}

export function ProductGrid({ products }: { products: Product[] }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-3">
      {products.map((product, index) => <ProductCard key={product.id} product={product} shortcut={index < 9 ? index + 1 : undefined} />)}
      {!products.length && <div className="col-span-full rounded-2xl border border-dashed border-neutral-300 bg-white py-16 text-center text-sm text-neutral-500">Nenhum produto encontrado. Tente outra busca.</div>}
    </div>
  )
}
