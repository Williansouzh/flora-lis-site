'use client'

import { SmartImage } from '@/components/ui/smart-image'
import type { CartLabels } from '@/lib/i18n/cart-labels'
import { Minus, Plus, Trash2 } from 'lucide-react'
import type { CartItem as CartItemType } from '@/types/cart'
import { formatCurrency } from '@/lib/utils/format'
import { useCartStore } from '@/store/cart-store'

export function CartItem({
  item,
  labels,
}: {
  item: CartItemType
  labels: CartLabels
}) {
  const updateQuantity = useCartStore((s) => s.updateQuantity)
  const removeItem = useCartStore((s) => s.removeItem)

  return (
    <li className="flex gap-3 py-4">
      <div className="relative size-20 shrink-0 overflow-hidden rounded-xl bg-creme-escuro">
        <SmartImage
          src={item.image || '/placeholder.svg'}
          alt={item.name}
          fill
          sizes="80px"
          className="object-cover"
        />
      </div>

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-sm font-medium text-texto break-words">{item.name}</p>
            {item.variantLabel && (
              <p className="text-xs text-texto-suave">{item.variantLabel}</p>
            )}
          </div>
          <button
            type="button"
            onClick={() => removeItem(item.productId, item.variantLabel)}
            className="-mr-2 -mt-2 inline-flex size-11 shrink-0 items-center justify-center rounded-full text-texto-suave transition-colors hover:bg-destructive/10 hover:text-destructive"
            aria-label={`Remover ${item.name} do carrinho`}
          >
            <Trash2 className="size-4" />
          </button>
        </div>

        <p className="mt-0.5 text-sm text-texto-suave">
          {formatCurrency(item.unitPrice)}
        </p>

        <div className="mt-auto flex items-center justify-between pt-2">
          <div className="flex items-center rounded-full border border-border">
            <button
              type="button"
              onClick={() =>
                updateQuantity(
                  item.productId,
                  item.variantLabel,
                  item.quantity - 1,
                )
              }
              className="inline-flex size-11 items-center justify-center rounded-full text-vinho hover:bg-rosa-suave sm:size-8"
              aria-label={labels.decrease}
            >
              <Minus className="size-3.5" />
            </button>
            <span
              className="w-8 text-center text-sm font-medium tabular-nums"
              aria-live="polite"
            >
              {item.quantity}
            </span>
            <button
              type="button"
              onClick={() =>
                updateQuantity(
                  item.productId,
                  item.variantLabel,
                  item.quantity + 1,
                )
              }
              disabled={item.quantity >= item.stock}
              className="inline-flex size-11 items-center justify-center rounded-full text-vinho hover:bg-rosa-suave disabled:opacity-40 sm:size-8"
              aria-label={labels.increase}
            >
              <Plus className="size-3.5" />
            </button>
          </div>
          <span className="text-sm font-semibold text-vinho">
            {formatCurrency(item.unitPrice * item.quantity)}
          </span>
        </div>
      </div>
    </li>
  )
}
