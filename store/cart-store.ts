'use client'

import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { CartItem } from '@/types/cart'

/**
 * Estado do carrinho com Zustand.
 *
 * Decisão: Zustand (em vez de Context + useReducer) porque o carrinho é um
 * estado global compartilhado entre header, drawer, catálogo e checkout, e o
 * middleware `persist` resolve a persistência em localStorage com uma linha,
 * evitando boilerplate de provider/reducer e re-renders desnecessários.
 */

interface CartState {
  items: CartItem[]
  isOpen: boolean
  addItem: (item: Omit<CartItem, 'quantity'>, quantity?: number) => void
  removeItem: (productId: string) => void
  updateQuantity: (productId: string, quantity: number) => void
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
          const existing = state.items.find(
            (i) => i.productId === item.productId,
          )
          if (existing) {
            const nextQty = Math.min(
              existing.quantity + quantity,
              item.stock,
            )
            return {
              isOpen: true,
              items: state.items.map((i) =>
                i.productId === item.productId
                  ? { ...i, quantity: nextQty }
                  : i,
              ),
            }
          }
          return {
            isOpen: true,
            items: [
              ...state.items,
              { ...item, quantity: Math.min(quantity, item.stock) },
            ],
          }
        }),

      removeItem: (productId) =>
        set((state) => ({
          items: state.items.filter((i) => i.productId !== productId),
        })),

      updateQuantity: (productId, quantity) =>
        set((state) => ({
          items: state.items
            .map((i) =>
              i.productId === productId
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
