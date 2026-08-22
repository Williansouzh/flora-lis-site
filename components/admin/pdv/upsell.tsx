'use client'

import { useState } from 'react'
import Image from 'next/image'
import useSWR from 'swr'
import { Plus, Sparkles, X } from 'lucide-react'
import { adminFetch } from '@/lib/api/admin-fetch'
import { formatCurrency } from '@/lib/utils/format'
import { usePdvStore } from '@/stores/pdv-store'
import type { Product, ProductCategory } from '@/types/product'
import { isSoldOut } from '@/lib/product-availability'
import { useTranslations } from 'next-intl'

/**
 * Regras de associação simples por categoria: o que sugerir logo após o
 * atendente adicionar um item de cada categoria. Fica no cliente por ora —
 * não há tela de configuração; ajustar aqui é o "cadastro" das regras.
 */
const UPSELL_RULES: Partial<Record<ProductCategory, ProductCategory[]>> = {
  buques: ['presentes', 'cartoes'],
  romance: ['cartoes', 'presentes'],
  eventos: ['presentes', 'buques'],
  presentes: ['cartoes'],
}

interface ProductPage {
  products: Product[]
}

async function fetchUpsellCandidates(categories: ProductCategory[]): Promise<Product[]> {
  const pages = await Promise.all(
    categories.map((category) =>
      adminFetch(`/api/products?category=${category}&limit=6&onlyActive=true`)
        .then((response) => response.json() as Promise<ProductPage>)
        .catch(() => ({ products: [] })),
    ),
  )
  return pages.flatMap((page) => page.products ?? [])
}

export function UpsellStrip() {
  const t = useTranslations('admin.pdv')
  const lastAddedCategory = usePdvStore((s) => s.lastAddedCategory)
  const cart = usePdvStore((s) => s.cart)
  const addProduct = usePdvStore((s) => s.addProduct)
  const [dismissedFor, setDismissedFor] = useState<ProductCategory | null>(null)
  const [flyingId, setFlyingId] = useState<string | null>(null)

  const categories = lastAddedCategory ? UPSELL_RULES[lastAddedCategory] ?? [] : []
  const swrKey = categories.length ? `pdv-upsell:${categories.join(',')}` : null
  const { data } = useSWR(swrKey, () => fetchUpsellCandidates(categories))

  if (!cart.length || !data || dismissedFor === lastAddedCategory) return null

  const cartIds = new Set(cart.map((item) => item.productId))
  const suggestions = data
    .filter((product) => product.isActive && !isSoldOut(product) && !cartIds.has(product.id))
    .sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured))
    .slice(0, 3)

  if (!suggestions.length) return null

  const add = (product: Product) => {
    const variant = product.variants?.find((item) => item.isActive !== false)
    addProduct(product, variant?.label ?? null, variant?.price)
    setFlyingId(product.id)
    window.setTimeout(() => setFlyingId(null), 350)
  }

  return (
    <div className="mb-3 animate-[pdv-slide-up_.4s_ease-out] rounded-[var(--radius-md)] border border-[color-mix(in_srgb,var(--color-primary)_18%,transparent)] bg-[color-mix(in_srgb,var(--color-primary)_4%,white)] p-3">
      <div className="mb-2 flex items-center justify-between">
        <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[var(--color-primary)]">
          <Sparkles className="size-3.5" /> {t('upsell.title')}
        </p>
        <button
          type="button"
          onClick={() => setDismissedFor(lastAddedCategory)}
          aria-label={t('upsell.dismiss')}
          className="grid size-6 place-items-center rounded-full text-neutral-400 hover:bg-white hover:text-neutral-600"
        >
          <X className="size-3.5" />
        </button>
      </div>
      <div className="flex gap-2 overflow-x-auto pb-1">
        {suggestions.map((product) => {
          const price = product.discountPrice ?? product.price
          return (
            <button
              key={product.id}
              type="button"
              onClick={() => add(product)}
              className={`relative flex w-32 shrink-0 flex-col overflow-hidden rounded-[var(--radius-sm)] border border-neutral-200 bg-white text-left transition hover:border-[var(--color-primary)] hover:shadow-sm active:scale-[.98] ${flyingId === product.id ? 'ring-2 ring-[var(--color-primary)]' : ''}`}
            >
              <span className="relative block aspect-square w-full bg-neutral-100">
                <Image src={product.images[0] || '/placeholder.svg'} alt={product.name} fill sizes="128px" className="object-cover" />
                <span className="absolute bottom-1 right-1 grid size-6 place-items-center rounded-full bg-[var(--color-primary)] text-white shadow"><Plus className="size-3.5" /></span>
              </span>
              <span className="flex flex-col gap-0.5 p-2">
                <span className="line-clamp-1 text-xs font-semibold text-neutral-900">{product.name}</span>
                <span className="text-xs font-bold tabular-nums text-[var(--color-primary)]">{formatCurrency(price)}</span>
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
