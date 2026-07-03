'use client'

import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { isSameCartLine, type CartItem } from '@/types/cart'

/**
 * Estado do carrinho com Zustand.
 *
 * Decisão: Zustand (em vez de Context + useReducer) porque o carrinho é um
 * estado global compartilhado entre header, drawer, catálogo e checkout, e o
 * middleware `persist` resolve a persistência em localStorage com uma linha,
 * evitando boilerplate de provider/reducer e re-renders desnecessários.
 *
 * Cada linha do carrinho é identificada por produto + variação: o mesmo
 * produto em tamanhos diferentes vira duas linhas independentes.
 */

interface CartState {
  items: CartItem[]
  isOpen: boolean
  addItem: (item: Omit<CartItem, 'quantity'>, quantity?: number) => void
  removeItem: (productId: string, variantLabel?: string | null) => void
  updateQuantity: (
    productId: string,
    variantLabel: string | null,
    quantity: number,
  ) => void
  clear: () => void
  openCart: () => void
  closeCart: () => void
  toggleCart: () => void
}

export const useCartStore = create<CartState>()(
  persist(
    (set) => ({
      items: [],
      isOpen: false,

      addItem: (item, quantity = 1) =>
        set((state) => {
          const variantLabel = item.variantLabel ?? null
          const existing = state.items.find((i) =>
            isSameCartLine(i, item.productId, variantLabel),
          )
          if (existing) {
            const nextQty = Math.min(existing.quantity + quantity, item.stock)
            return {
              isOpen: true,
              items: state.items.map((i) =>
                isSameCartLine(i, item.productId, variantLabel)
                  ? { ...i, quantity: nextQty }
                  : i,
              ),
            }
          }
          return {
            isOpen: true,
            items: [
              ...state.items,
              { ...item, variantLabel, quantity: Math.min(quantity, item.stock) },
            ],
          }
        }),

      removeItem: (productId, variantLabel = null) =>
        set((state) => ({
          items: state.items.filter(
            (i) => !isSameCartLine(i, productId, variantLabel),
          ),
        })),

      updateQuantity: (productId, variantLabel, quantity) =>
        set((state) => ({
          items: state.items
            .map((i) =>
              // `?? null` cobre itens persistidos antes das variações existirem.
              isSameCartLine(i, productId, variantLabel ?? null)
                ? { ...i, quantity: Math.max(0, Math.min(quantity, i.stock)) }
                : i,
            )
            .filter((i) => i.quantity > 0),
        })),

      clear: () => set({ items: [] }),
      openCart: () => set({ isOpen: true }),
      closeCart: () => set({ isOpen: false }),
      toggleCart: () => set((state) => ({ isOpen: !state.isOpen })),
    }),
    {
      name: 'flora-lis-cart',
      partialize: (state) => ({ items: state.items }),
    },
  ),
)

/** Selectors derivados (evitam recalcular em cada componente). */
export const selectTotalItems = (state: CartState) =>
  state.items.reduce((sum, i) => sum + i.quantity, 0)

export const selectSubtotal = (state: CartState) =>
  state.items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0)
