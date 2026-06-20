'use client'

import { useState } from 'react'
import { Check, ShoppingBag } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { Product } from '@/types/product'
import { useCartStore } from '@/store/cart-store'

interface AddToCartButtonProps {
  product: Product
  quantity?: number
  className?: string
  variant?: 'solid' | 'soft'
  label?: string
}

/** Preço efetivo (com desconto quando houver) em centavos. */
export function effectivePrice(product: Product): number {
  return product.discountPrice ?? product.price
}

export function AddToCartButton({
  product,
  quantity = 1,
  className,
  variant = 'solid',
  label = 'Adicionar ao carrinho',
}: AddToCartButtonProps) {
  const addItem = useCartStore((s) => s.addItem)
  const [added, setAdded] = useState(false)
  const soldOut = product.stock <= 0

  function handleClick() {
    if (soldOut) return
    addItem(
      {
        productId: product.id,
        slug: product.slug,
        name: product.name,
        image: product.images[0] ?? '',
        unitPrice: effectivePrice(product),
        stock: product.stock,
      },
      quantity,
    )
    setAdded(true)
    setTimeout(() => setAdded(false), 1500)
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={soldOut}
      className={cn(
        'inline-flex h-11 items-center justify-center gap-2 rounded-full px-5 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50',
        variant === 'solid' &&
          'bg-vinho text-primary-foreground hover:bg-vinho-escuro',
        variant === 'soft' && 'bg-rosa-suave text-vinho hover:bg-rosa',
        className,
      )}
      aria-label={soldOut ? 'Produto esgotado' : `${label}: ${product.name}`}
    >
      {added ? (
        <>
          <Check className="size-4" /> Adicionado
        </>
      ) : (
        <>
          <ShoppingBag className="size-4" />
          {soldOut ? 'Esgotado' : label}
        </>
      )}
    </button>
  )
}
