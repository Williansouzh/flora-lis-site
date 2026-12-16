'use client'

import { useMemo, useState } from 'react'
import { Plus, Check } from 'lucide-react'
import { SmartImage } from '@/components/ui/smart-image'
import { useCartStore } from '@/store/cart-store'
import { formatCurrency } from '@/lib/utils/format'
import type { Product } from '@/types/product'
import { availableOf, isSoldOut } from '@/lib/product-availability'

/**
 * Sugestões de produtos no checkout (cross-sell). Mostra itens em destaque que
 * ainda não estão no carrinho, com adição em um clique para aumentar o ticket.
 */
export function CheckoutUpsell({
  products,
  labels,
}: {
  products: Product[]
  /** Resolvidos no servidor — este componente é client (lê o carrinho). */
  labels: { title: string; subtitle: string }
}) {
  const items = useCartStore((s) => s.items)
  const addItem = useCartStore((s) => s.addItem)

  const inCart = useMemo(() => new Set(items.map((i) => i.productId)), [items])
  // Produtos com variações exigem escolha na página deles — fora do 1-clique.
  const suggestions = products
    .filter((p) => !isSoldOut(p) && !inCart.has(p.id) && !p.variants?.length)
    .slice(0, 3)

  if (suggestions.length === 0) return null

  return (
    // Borda tracejada + fundo creme: destaca a seção como um "extra" sem
    // competir com o card sólido do resumo acima.
    <section className="rounded-xl border border-dashed border-border bg-creme/60 p-6">
      <h2 className="font-serif text-xl font-light text-vinho">
        {labels.title}
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">{labels.subtitle}</p>
      <ul className="mt-4 flex flex-col gap-3">
        {suggestions.map((product) => (
          <SuggestionRow key={product.id} product={product} onAdd={addItem} />
        ))}
      </ul>
    </section>
  )
}

function SuggestionRow({
  product,
  onAdd,
}: {
  product: Product
  onAdd: ReturnType<typeof useCartStore.getState>['addItem']
}) {
  const [added, setAdded] = useState(false)
  const price = product.discountPrice ?? product.price

  function handleAdd() {
    onAdd({
      productId: product.id,
      slug: product.slug,
      name: product.name,
      image: product.images[0] ?? '',
      variantLabel: null,
      unitPrice: price,
      stock: availableOf(product),
    })
    setAdded(true)
    setTimeout(() => setAdded(false), 1500)
  }

  return (
    <li className="flex items-center gap-3">
      <div className="relative size-14 shrink-0 overflow-hidden bg-secondary">
        <SmartImage
          src={product.images[0] ?? ''}
          alt={product.name}
          fill
          className="object-cover"
          sizes="56px"
        />
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-foreground">
          {product.name}
        </p>
        <p className="checkout-tabular text-xs font-medium text-vinho">
          {formatCurrency(price)}
        </p>
      </div>
      <button
        type="button"
        onClick={handleAdd}
        aria-label={`Adicionar ${product.name} ao carrinho`}
        className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-lg border border-vinho px-3 py-2 text-xs font-medium text-vinho transition-colors hover:bg-vinho hover:text-primary-foreground"
      >
        {added ? <Check className="size-3.5" /> : <Plus className="size-3.5" />}
        {added ? 'Adicionado' : 'Adicionar'}
      </button>
    </li>
  )
}
