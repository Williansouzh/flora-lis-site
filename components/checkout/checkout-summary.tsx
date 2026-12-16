'use client'

import { useState } from 'react'
import type { CheckoutLabels } from '@/lib/i18n/checkout-labels'
import { ChevronDown } from 'lucide-react'
import { SmartImage } from '@/components/ui/smart-image'
import { selectSubtotal, useCartStore } from '@/store/cart-store'
import { useCheckoutUiStore } from '@/store/checkout-ui-store'
import { formatCurrency } from '@/lib/utils/format'
import { cn } from '@/lib/utils'

export function CheckoutSummary({ labels }: { labels: CheckoutLabels }) {
  const items = useCartStore((s) => s.items)
  const giftCardEnabled = useCheckoutUiStore((s) => s.giftCardEnabled)
  const giftCardPrice = useCheckoutUiStore((s) => s.giftCardPrice)
  const deliveryFee = useCheckoutUiStore((s) => s.deliveryFee)
  const couponDiscount = useCheckoutUiStore((s) => s.couponDiscount)
  const cashbackUsed = useCheckoutUiStore((s) => s.cashbackUsed)
  const couponCode = useCheckoutUiStore((s) => s.couponCode)

  const subtotal = useCartStore(selectSubtotal)
  const giftCardFee = giftCardEnabled ? giftCardPrice : 0
  /*
   * Prévia do total. O saldo entra como ABATIMENTO no fim, depois do cupom —
   * a mesma ordem que a API aplica (ver `loyalty-policy.ts`). A API é quem
   * decide o valor final; aqui é só o que o cliente enxerga enquanto escolhe.
   */
  const total = Math.max(
    0,
    subtotal + giftCardFee + deliveryFee - couponDiscount - cashbackUsed,
  )
  const itemCount = items.reduce((n, i) => n + i.quantity, 0)

  /*
   * No mobile o resumo abre recolhido para não empurrar o formulário para
   * baixo da dobra — o total continua sempre visível no cabeçalho. No desktop
   * (lg) o conteúdo é sempre exibido e o botão de accordion fica inerte.
   */
  const [open, setOpen] = useState(false)

  return (
    <aside className="checkout-card overflow-hidden rounded-xl border border-border bg-card">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-3 p-4 text-left sm:p-6 lg:pointer-events-none"
      >
        <h2 className="min-w-0 truncate font-serif text-lg font-light text-vinho sm:text-xl">
          {labels.summary.title}
        </h2>
        <span className="flex shrink-0 items-center gap-2.5 lg:hidden">
          <span className="checkout-tabular font-medium text-vinho">
            {formatCurrency(total)}
          </span>
          <ChevronDown
            className={cn(
              'size-4 text-texto-suave transition-transform',
              open && 'rotate-180',
            )}
            strokeWidth={1.5}
          />
        </span>
      </button>

      <div className={cn('px-4 pb-4 sm:px-6 sm:pb-6', !open && 'hidden lg:block')}>
        <ul className="flex flex-col divide-y divide-[color:var(--creme-escuro)]">
          {items.map((item) => (
            <li
              key={item.productId}
              className="flex items-center gap-3 py-3 first:pt-0"
            >
              {/* Foto reta (regra do design system); o wrapper não arredonda. */}
              <div className="relative size-14 shrink-0 overflow-hidden bg-secondary">
                <SmartImage
                  src={item.image}
                  alt={item.name}
                  fill
                  className="object-cover"
                  sizes="56px"
                />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-foreground">
                  {item.name}
                </p>
                <p className="checkout-tabular text-xs text-muted-foreground">
                  {item.quantity} × {formatCurrency(item.unitPrice)}
                </p>
              </div>
              <span className="checkout-tabular shrink-0 text-sm font-medium text-foreground">
                {formatCurrency(item.unitPrice * item.quantity)}
              </span>
            </li>
          ))}
          {items.length === 0 && (
            <li className="py-3 text-sm text-muted-foreground">
              {labels.summary.empty}
            </li>
          )}
        </ul>

        <dl className="mt-5 flex flex-col gap-2 border-t border-border pt-4 text-sm">
          <Row
            label={labels.summary.subtotal}
            value={formatCurrency(subtotal)}
            muted
          />
          {giftCardFee > 0 && (
            <Row
              label={labels.summary.giftCard}
              value={formatCurrency(giftCardFee)}
              muted
            />
          )}
          {deliveryFee > 0 && (
            <Row
              label={labels.summary.deliveryFee}
              value={formatCurrency(deliveryFee)}
              muted
            />
          )}
          {cashbackUsed > 0 && (
            <div className="flex items-baseline justify-between text-musgo">
              <dt>{labels.wallet.balance}</dt>
              <dd className="checkout-tabular">
                - {formatCurrency(cashbackUsed)}
              </dd>
            </div>
          )}
          {couponDiscount > 0 && (
            <div className="flex justify-between text-dourado">
              <dt>Cupom {couponCode ? `(${couponCode})` : ''}</dt>
              <dd className="checkout-tabular">
                - {formatCurrency(couponDiscount)}
              </dd>
            </div>
          )}
          {/* Total: divisória mais pronunciada + destaque em vinho. */}
          <div className="mt-1 flex items-baseline justify-between border-t-2 border-border pt-3">
            <dt className="font-serif text-lg font-light text-foreground">
              Total
              {itemCount > 0 && (
                <span className="ml-2 text-xs font-normal text-texto-suave">
                  {itemCount} {itemCount === 1 ? 'item' : 'itens'}
                </span>
              )}
            </dt>
            <dd className="checkout-tabular text-xl font-semibold text-vinho">
              {formatCurrency(total)}
            </dd>
          </div>
        </dl>
      </div>
    </aside>
  )
}

function Row({
  label,
  value,
  muted,
}: {
  label: string
  value: string
  muted?: boolean
}) {
  return (
    <div
      className={cn('flex justify-between', muted && 'text-muted-foreground')}
    >
      <dt>{label}</dt>
      <dd className="checkout-tabular">{value}</dd>
    </div>
  )
}
