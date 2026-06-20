'use client'

import { useState } from 'react'
import { Minus, Plus } from 'lucide-react'
import type { Product } from '@/types/product'
import { AddToCartButton } from './add-to-cart-button'

/** Seletor de quantidade + botão de adicionar, respeitando o estoque. */
export function ProductPurchase({ product }: { product: Product }) {
  const [quantity, setQuantity] = useState(1)
  const maxReached = quantity >= product.stock
  const soldOut = product.stock <= 0

  return (
    <div className="flex flex-col gap-4">
      {!soldOut && (
        <div className="flex items-center gap-4">
          <span className="text-sm font-medium text-foreground">Quantidade</span>
          <div className="inline-flex items-center rounded-full border border-border">
            <button
              type="button"
              onClick={() => setQuantity((q) => Math.max(1, q - 1))}
              disabled={quantity <= 1}
              aria-label="Diminuir quantidade"
              className="flex size-10 items-center justify-center rounded-full text-foreground disabled:opacity-40"
            >
              <Minus className="size-4" />
            </button>
            <span className="w-8 text-center text-sm font-medium" aria-live="polite">
              {quantity}
            </span>
            <button
              type="button"
              onClick={() => setQuantity((q) => Math.min(product.stock, q + 1))}
              disabled={maxReached}
              aria-label="Aumentar quantidade"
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

      <AddToCartButton product={product} quantity={quantity} className="w-full sm:w-auto" />
    </div>
  )
}
