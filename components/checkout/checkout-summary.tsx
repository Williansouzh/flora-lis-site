'use client'

import { SmartImage } from '@/components/ui/smart-image'
import { selectSubtotal, useCartStore } from '@/store/cart-store'
import { useCheckoutUiStore } from '@/store/checkout-ui-store'
import { formatCurrency } from '@/lib/utils/format'

export function CheckoutSummary() {
  const items = useCartStore((s) => s.items)
  const giftCardEnabled = useCheckoutUiStore((s) => s.giftCardEnabled)
  const giftCardPrice = useCheckoutUiStore((s) => s.giftCardPrice)
  const deliveryFee = useCheckoutUiStore((s) => s.deliveryFee)
  const couponDiscount = useCheckoutUiStore((s) => s.couponDiscount)
  const couponCode = useCheckoutUiStore((s) => s.couponCode)

  const subtotal = useCartStore(selectSubtotal)
  const giftCardFee = giftCardEnabled ? giftCardPrice : 0
  const total = Math.max(0, subtotal + giftCardFee + deliveryFee - couponDiscount)

  return (
    <aside className="rounded-xl border border-border bg-card p-6">
      <h2 className="font-serif text-xl text-vinho">Resumo do pedido</h2>
      <ul className="mt-4 flex flex-col gap-4">
        {items.map((item) => (
          <li key={item.productId} className="flex items-center gap-3">
            <div className="relative size-14 shrink-0 overflow-hidden rounded-md bg-rosa-claro">
              <SmartImage src={item.image} alt={item.name} fill className="object-cover" sizes="56px" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-foreground">{item.name}</p>
              <p className="text-xs text-muted-foreground">
                {item.quantity} × {formatCurrency(item.unitPrice)}
              </p>
            </div>
            <span className="text-sm font-medium text-foreground">
              {formatCurrency(item.unitPrice * item.quantity)}
            </span>
          </li>
        ))}
        {items.length === 0 && (
          <li className="text-sm text-muted-foreground">Seu carrinho está vazio.</li>
        )}
      </ul>

      <dl className="mt-6 flex flex-col gap-2 border-t border-border pt-4 text-sm">
        <div className="flex justify-between text-muted-foreground">
          <dt>Subtotal</dt>
          <dd>{formatCurrency(subtotal)}</dd>
        </div>
        {giftCardFee > 0 && (
          <div className="flex justify-between text-muted-foreground">
            <dt>Cartão com mensagem</dt>
            <dd>{formatCurrency(giftCardFee)}</dd>
          </div>
        )}
        {deliveryFee > 0 && (
          <div className="flex justify-between text-muted-foreground">
            <dt>Taxa de entrega</dt>
            <dd>{formatCurrency(deliveryFee)}</dd>
          </div>
        )}
        {couponDiscount > 0 && (
          <div className="flex justify-between text-dourado">
            <dt>Cupom {couponCode ? `(${couponCode})` : ''}</dt>
            <dd>- {formatCurrency(couponDiscount)}</dd>
          </div>
        )}
        <div className="flex justify-between border-t border-border pt-2 text-base font-semibold text-foreground">
          <dt>Total</dt>
          <dd>{formatCurrency(total)}</dd>
        </div>
      </dl>
    </aside>
  )
}
