'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Check, ShoppingBag } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { Product, ProductVariant } from '@/types/product'
import { useCartStore } from '@/store/cart-store'
import { trackFunnel } from '@/lib/analytics/funnel'

interface AddToCartButtonProps {
  product: Product
  quantity?: number
  /** Variação escolhida — obrigatória quando o produto tem variações. */
  selectedVariant?: ProductVariant | null
  className?: string
  variant?: 'solid' | 'soft' | 'quiet'
  label?: string
}

/** Preço efetivo (com desconto quando houver) em centavos. */
export function effectivePrice(product: Product): number {
  return product.discountPrice ?? product.price
}

/*
 * `rounded-lg` (e não `rounded-full`): o token --radius é o que a loja controla
 * em Aparência. Pílula fixa ignorava a escolha dela e dava a mesma cara de
 * e-commerce genérico em todas as lojas.
 *
 * `quiet` é a variante dos CARDS de listagem: contorno fino, sem preenchimento.
 * Num grid, quatro botões sólidos competem com as próprias fotos dos produtos —
 * a ação continua a um clique, mas para de gritar.
 */
const buttonClasses = (
  variant: 'solid' | 'soft' | 'quiet',
  className?: string,
) =>
  cn(
    'inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50',
    variant !== 'quiet' && 'h-11 px-5 text-sm',
    variant === 'solid' && 'bg-vinho text-primary-foreground hover:bg-vinho-escuro',
    variant === 'soft' && 'bg-rosa-suave text-vinho hover:bg-rosa',
    variant === 'quiet' &&
      'h-10 border border-border px-4 text-[0.6875rem] uppercase tracking-[0.15em] text-texto hover:border-vinho hover:text-vinho',
    className,
  )

export function AddToCartButton({
  product,
  quantity = 1,
  selectedVariant = null,
  className,
  variant = 'solid',
  label = 'Adicionar ao carrinho',
}: AddToCartButtonProps) {
  const addItem = useCartStore((s) => s.addItem)
  const [added, setAdded] = useState(false)
  const soldOut = product.stock <= 0
  const hasVariants = Boolean(product.variants?.length)

  // Produto com variações fora da página dele (cards, listas): leva para a
  // página do produto, onde a variação é escolhida.
  if (hasVariants && !selectedVariant && !soldOut) {
    return (
      <Link
        href={`/produtos/${product.slug}`}
        className={buttonClasses(variant, className)}
        aria-label={`Escolher opções de ${product.name}`}
      >
        {variant !== 'quiet' && <ShoppingBag className="size-4" />}
        Escolher opções
      </Link>
    )
  }

  function handleClick() {
    if (soldOut) return
    addItem(
      {
        productId: product.id,
        slug: product.slug,
        name: product.name,
        image: product.images[0] ?? '',
        variantLabel: selectedVariant?.label ?? null,
        unitPrice: selectedVariant?.price ?? effectivePrice(product),
        stock: product.stock,
      },
      quantity,
    )
    trackFunnel('add_to_cart')
    setAdded(true)
    setTimeout(() => setAdded(false), 1500)
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={soldOut}
      className={buttonClasses(variant, className)}
      aria-label={soldOut ? 'Produto esgotado' : `${label}: ${product.name}`}
    >
      {added ? (
        <>
          <Check className="size-4" /> Adicionado
        </>
      ) : (
        <>
          {variant !== 'quiet' && <ShoppingBag className="size-4" />}
          {soldOut ? 'Esgotado' : label}
        </>
      )}
    </button>
  )
}
