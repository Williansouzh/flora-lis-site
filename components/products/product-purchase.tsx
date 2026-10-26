'use client'

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { PurchaseLabels } from '@/lib/i18n/purchase-labels'
import { Minus, Plus } from 'lucide-react'
import { cn } from '@/lib/utils'
import { formatCurrency } from '@/lib/utils/format'
import type { Product, ProductVariant } from '@/types/product'
import { AddToCartButton, effectivePrice } from './add-to-cart-button'

/**
 * Seletor de variação (quando houver) + quantidade + botão de adicionar,
 * respeitando o estoque (compartilhado entre as variações).
 *
 * No celular, quando o botão principal sai da tela, uma barra fixa repete
 * nome, preço e a ação com a MESMA quantidade e variação — por isso ela mora
 * aqui e não na página: o estado é este.
 */
export function ProductPurchase({
  product,
  labels,
  stockLabel,
  buyBarLabel,
}: {
  product: Product
  /** Resolvidos no servidor pela página — ver `lib/i18n/server-labels`. */
  labels: PurchaseLabels
  /**
   * "N em estoque", já com a contagem — o client não carrega ICU. A
   * visualização rápida resolve os textos uma vez para o grid inteiro e não
   * tem como mandar a contagem de cada produto; ali vale o texto fixo.
   */
  stockLabel?: string
  /** Nome acessível da barra fixa do celular. Sem ele (modal), não há barra. */
  buyBarLabel?: string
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

  const mainActionRef = useRef<HTMLDivElement>(null)
  const [mainActionVisible, setMainActionVisible] = useState(true)
  const showBuyBar = Boolean(buyBarLabel) && !soldOut && !mainActionVisible

  useEffect(() => {
    const target = mainActionRef.current
    if (!target || soldOut || !buyBarLabel) return
    const observer = new IntersectionObserver(([entry]) =>
      setMainActionVisible(entry.isIntersecting),
    )
    observer.observe(target)
    return () => observer.disconnect()
  }, [soldOut, buyBarLabel])

  // O botão flutuante do WhatsApp sobe enquanto a barra estiver na tela.
  useEffect(() => {
    if (!showBuyBar) return
    document.documentElement.dataset.buyBar = ''
    return () => {
      delete document.documentElement.dataset.buyBar
    }
  }, [showBuyBar])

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
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <span aria-hidden className="size-1.5 rounded-full bg-musgo" />
          {stockLabel ?? `${product.stock} em estoque`}
        </p>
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
        </div>
      )}

      <div ref={mainActionRef}>
        <AddToCartButton
          product={product}
          quantity={quantity}
          selectedVariant={selectedVariant}
          className="w-full sm:w-auto"
          label={labels.addToCart}
          labels={labels}
        />
      </div>

      {/*
        Portal no body: o `.route-transition` do layout mantém um transform da
        animação de entrada, e transform vira o bloco de contenção de `fixed` —
        dentro dele a barra ficaria presa ao fim da página, não à tela.
      */}
      {showBuyBar &&
        createPortal(
          <div
            role="region"
            aria-label={buyBarLabel}
            className="fixed inset-x-0 bottom-0 z-40 flex items-center gap-4 border-t border-border bg-background px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:hidden"
          >
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs text-muted-foreground">
                {product.name}
                {selectedVariant && ` · ${selectedVariant.label}`}
              </p>
              <p className="font-medium text-foreground">
                {formatCurrency(
                  selectedVariant?.price ?? effectivePrice(product),
                )}
              </p>
            </div>
            <AddToCartButton
              product={product}
              quantity={quantity}
              selectedVariant={selectedVariant}
              className="shrink-0"
              label={labels.addToCart}
              labels={labels}
            />
          </div>,
          document.body,
        )}
    </div>
  )
}
