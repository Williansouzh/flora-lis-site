'use client'

import { useState } from 'react'
import type { PurchaseLabels } from '@/lib/i18n/purchase-labels'
import { Minus, Plus } from 'lucide-react'
import { cn } from '@/lib/utils'
import { formatCurrency } from '@/lib/utils/format'
import type { Product, ProductVariant } from '@/types/product'
import { AddToCartButton } from './add-to-cart-button'

/**
 * Seletor de variação (quando houver) + quantidade + botão de adicionar,
 * respeitando o estoque (compartilhado entre as variações).
 */
export function ProductPurchase({
  product,
  labels,
}: {
  product: Product
  /** Resolvidos no servidor pela página — ver `lib/i18n/server-labels`. */
  labels: PurchaseLabels
}) {
  const [quantity, setQuantity] = useState(1)
  const variants = (product.variants ?? []).filter(
    (variant) => variant.isActive !== false,
  )
  const [selectedVariant, setSelectedVariant] = useState<ProductVariant | null>(
    variants.length > 0 ? variants[0] : null,
  )
  const maxReached = quantity >= product.stock
  const soldOut = product.stock <= 0

  return (
    <div className="flex flex-col gap-4">
      {variants.length > 0 && !soldOut && (
        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium text-foreground">
            {labels.options}
          </span>
          <div
            className="flex flex-wrap gap-2"
            role="radiogroup"
            aria-label={labels.variant}
          >
            {variants.map((variant) => {
              const selected = selectedVariant?.label === variant.label
              return (
                <button
                  key={variant.id ?? variant.label}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setSelectedVariant(variant)}
                  className={cn(
                    'rounded-full border px-4 py-2 text-sm font-medium transition-colors',
                    selected
                      ? 'border-vinho bg-vinho text-primary-foreground'
                      : 'border-border text-foreground hover:border-vinho hover:text-vinho',
                  )}
                >
                  {variant.label}
                  <span
                    className={cn(
                      'ml-2 text-xs',
                      selected ? 'opacity-80' : 'text-muted-foreground',
                    )}
                  >
                    {formatCurrency(variant.price)}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      )}

      {!soldOut && (
        <div className="flex items-center gap-4">
          <span className="text-sm font-medium text-foreground">
            {labels.quantity}
          </span>
          <div className="inline-flex items-center rounded-full border border-border">
            <button
              type="button"
              onClick={() => setQuantity((q) => Math.max(1, q - 1))}
              disabled={quantity <= 1}
              aria-label={labels.decrease}
              className="flex size-10 items-center justify-center rounded-full text-foreground disabled:opacity-40"
            >
              <Minus className="size-4" />
            </button>
            <span
              className="w-8 text-center text-sm font-medium"
              aria-live="polite"
            >
              {quantity}
            </span>
            <button
              type="button"
              onClick={() => setQuantity((q) => Math.min(product.stock, q + 1))}
              disabled={maxReached}
              aria-label={labels.increase}
              className="flex size-10 items-center justify-center rounded-full text-foreground disabled:opacity-40"
            >
              <Plus className="size-4" />
            </button>
          </div>
          <span className="text-xs text-muted-foreground">
            {product.stock} em estoque
          </span>
        </div>
      )}

      <AddToCartButton
        product={product}
        quantity={quantity}
        selectedVariant={selectedVariant}
        className="w-full sm:w-auto"
        label={labels.addToCart}
        labels={labels}
      />
    </div>
  )
}
