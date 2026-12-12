'use client'

import { useEffect, useRef } from 'react'
import type { CartLabels } from '@/lib/i18n/cart-labels'
import { LocaleLink } from '@/components/i18n/locale-link'
import { usePathname } from 'next/navigation'
import { ShoppingBag, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { formatCurrency } from '@/lib/utils/format'
import {
  selectSubtotal,
  selectTotalItems,
  useCartStore,
} from '@/store/cart-store'
import { CartItem } from './cart-item'

export function CartDrawer({ labels }: { labels: CartLabels }) {
  const isOpen = useCartStore((s) => s.isOpen)
  const closeCart = useCartStore((s) => s.closeCart)
  const items = useCartStore((s) => s.items)
  const subtotal = useCartStore(selectSubtotal)
  const totalItems = useCartStore(selectTotalItems)
  const pathname = usePathname()
  const drawerRef = useRef<HTMLElement>(null)
  const previousFocusRef = useRef<HTMLElement | null>(null)
  const previousPathnameRef = useRef(pathname)

  // Bloqueia o fundo, prende o foco e o devolve ao gatilho ao fechar.
  useEffect(() => {
    if (!isOpen) return
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null
    const focusable =
      'a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])'
    const focusFirst = requestAnimationFrame(() => {
      drawerRef.current?.querySelector<HTMLElement>(focusable)?.focus()
    })
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        closeCart()
        return
      }
      if (event.key !== 'Tab') return

      const items = drawerRef.current?.querySelectorAll<HTMLElement>(focusable)
      if (!items?.length) return
      const first = items[0]
      const last = items[items.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      cancelAnimationFrame(focusFirst)
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
      previousFocusRef.current?.focus({ preventScroll: true })
    }
  }, [isOpen, closeCart])

  useEffect(() => {
    if (previousPathnameRef.current === pathname) return
    previousPathnameRef.current = pathname
    if (isOpen) closeCart()
  }, [pathname, isOpen, closeCart])

  return (
    <>
      <div
        aria-hidden={!isOpen}
        onClick={closeCart}
        className={cn(
          'fixed inset-0 z-50 bg-vinho-escuro/40 backdrop-blur-sm transition-opacity duration-300',
          isOpen ? 'opacity-100' : 'pointer-events-none opacity-0',
        )}
      />

      <aside
        ref={drawerRef}
        role="dialog"
        aria-modal="true"
        aria-label={labels.title}
        aria-hidden={!isOpen}
        inert={!isOpen}
        className={cn(
          'fixed right-0 top-0 z-50 flex h-dvh w-full max-w-md flex-col bg-creme shadow-2xl transition-transform duration-300',
          isOpen ? 'translate-x-0' : 'translate-x-full',
        )}
      >
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <h2 className="font-heading text-xl font-semibold text-vinho">
            Seu carrinho
            {totalItems > 0 && (
              <span className="ml-2 text-sm font-normal text-texto-suave">
                ({totalItems})
              </span>
            )}
          </h2>
          <button
            type="button"
            onClick={closeCart}
            className="inline-flex size-11 items-center justify-center rounded-full text-vinho hover:bg-rosa-suave"
            aria-label={labels.close}
          >
            <X className="size-5" />
          </button>
        </div>

        {items.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
            <div className="flex size-16 items-center justify-center rounded-full bg-rosa-suave">
              <ShoppingBag className="size-7 text-vinho" />
            </div>
            <div>
              <p className="font-heading text-lg text-vinho">{labels.empty}</p>
              <p className="mt-1 text-sm text-texto-suave">
                {labels.emptyHint}
              </p>
            </div>
            <LocaleLink
              href="/produtos"
              className="mt-2 inline-flex h-11 items-center justify-center rounded-full bg-vinho px-6 text-sm font-medium text-primary-foreground transition-colors hover:bg-vinho-escuro"
            >
              {labels.browse}
            </LocaleLink>
          </div>
        ) : (
          <>
            <ul className="flex-1 divide-y divide-border overflow-y-auto px-5">
              {items.map((item) => (
                <CartItem
                  key={`${item.productId}:${item.variantLabel ?? ''}`}
                  item={item}
                  labels={labels}
                />
              ))}
            </ul>

            <div className="border-t border-border bg-card px-5 pt-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
              <div className="mb-4 flex items-center justify-between">
                <span className="text-sm text-texto-suave">
                  {labels.subtotal}
                </span>
                <span className="font-heading text-xl font-semibold text-vinho">
                  {formatCurrency(subtotal)}
                </span>
              </div>
              <LocaleLink
                href="/checkout"
                className="flex h-12 w-full items-center justify-center rounded-full bg-vinho text-sm font-medium text-primary-foreground transition-colors hover:bg-vinho-escuro"
              >
                {labels.checkout}
              </LocaleLink>
              <p className="mt-3 text-center text-xs text-texto-suave">
                {labels.paymentNote}
              </p>
            </div>
          </>
        )}
      </aside>
    </>
  )
}
