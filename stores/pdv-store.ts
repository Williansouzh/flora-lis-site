'use client'

import { create } from 'zustand'
import type { PosPaymentMethod } from '@/types/order'
import type { Product, ProductCategory } from '@/types/product'

export interface CartItem {
  key: string
  productId: string
  name: string
  image: string
  variantLabel: string | null
  unitPrice: number
  quantity: number
  maxStock: number
  category: ProductCategory
  note: string
}

type DiscountKind = 'fixed' | 'percent'
type ComandaView = 'list' | 'basket'

interface PdvState {
  cart: CartItem[]
  searchQuery: string
  selectedCategory: string
  paymentMethod: PosPaymentMethod | null
  cashReceived: number
  discountKind: DiscountKind
  discountValue: number
  isProcessing: boolean
  comandaView: ComandaView
  lastAddedCategory: ProductCategory | null
  /** Respostas dos campos extras da loja (`grupo_campo → valor`). */
  extraFields: Record<string, string>
  setSearchQuery: (value: string) => void
  setSelectedCategory: (value: string) => void
  setPaymentMethod: (value: PosPaymentMethod | null) => void
  setCashReceived: (value: number) => void
  setDiscount: (kind: DiscountKind, value: number) => void
  setProcessing: (value: boolean) => void
  addProduct: (product: Product, variantLabel?: string | null, price?: number) => void
  changeQuantity: (key: string, delta: number) => void
  removeItem: (key: string) => void
  setItemNote: (key: string, note: string) => void
  setExtraField: (name: string, value: string) => void
  reorderCart: (fromKey: string, toKey: string) => void
  setComandaView: (view: ComandaView) => void
  resetSale: () => void
}

const initialSale = {
  cart: [] as CartItem[],
  paymentMethod: null as PosPaymentMethod | null,
  cashReceived: 0,
  discountKind: 'fixed' as DiscountKind,
  discountValue: 0,
  isProcessing: false,
  lastAddedCategory: null as ProductCategory | null,
  // Faz parte do `initialSale`: os dados do falecido da venda anterior não
  // podem sobrar na comanda seguinte.
  extraFields: {} as Record<string, string>,
}

export const usePdvStore = create<PdvState>((set) => ({
  ...initialSale,
  searchQuery: '',
  selectedCategory: 'todos',
  comandaView: 'list',
  setSearchQuery: (searchQuery) => set({ searchQuery }),
  setSelectedCategory: (selectedCategory) => set({ selectedCategory }),
  setPaymentMethod: (paymentMethod) => set({ paymentMethod, cashReceived: 0 }),
  setCashReceived: (cashReceived) => set({ cashReceived: Math.max(0, cashReceived) }),
  setDiscount: (discountKind, discountValue) =>
    set({ discountKind, discountValue: Math.max(0, discountValue) }),
  setProcessing: (isProcessing) => set({ isProcessing }),
  addProduct: (product, variantLabel = null, price) =>
    set((state) => {
      if (product.stock <= 0) return state
      const key = `${product.id}:${variantLabel ?? ''}`
      const existing = state.cart.find((item) => item.key === key)
      if (existing) {
        if (existing.quantity >= existing.maxStock) return state
        return {
          cart: state.cart.map((item) =>
            item.key === key ? { ...item, quantity: item.quantity + 1 } : item,
          ),
          lastAddedCategory: product.category,
        }
      }
      return {
        cart: [
          ...state.cart,
          {
            key,
            productId: product.id,
            name: product.name,
            image: product.images[0] || '/placeholder.svg',
            variantLabel,
            unitPrice: price ?? product.discountPrice ?? product.price,
            quantity: 1,
            maxStock: product.stock,
            category: product.category,
            note: '',
          },
        ],
        lastAddedCategory: product.category,
      }
    }),
  changeQuantity: (key, delta) =>
    set((state) => ({
      cart: state.cart
        .map((item) =>
          item.key === key
            ? { ...item, quantity: Math.min(item.maxStock, item.quantity + delta) }
            : item,
        )
        .filter((item) => item.quantity > 0),
    })),
  removeItem: (key) =>
    set((state) => ({ cart: state.cart.filter((item) => item.key !== key) })),
  setItemNote: (key, note) =>
    set((state) => ({
      cart: state.cart.map((item) => (item.key === key ? { ...item, note } : item)),
    })),
  setExtraField: (name, value) =>
    set((state) => ({ extraFields: { ...state.extraFields, [name]: value } })),
  reorderCart: (fromKey, toKey) =>
    set((state) => {
      if (fromKey === toKey) return state
      const fromIndex = state.cart.findIndex((item) => item.key === fromKey)
      const toIndex = state.cart.findIndex((item) => item.key === toKey)
      if (fromIndex < 0 || toIndex < 0) return state
      const cart = [...state.cart]
      const [moved] = cart.splice(fromIndex, 1)
      cart.splice(toIndex, 0, moved)
      return { cart }
    }),
  setComandaView: (comandaView) => set({ comandaView }),
  resetSale: () => set(initialSale),
}))

export function pdvTotals(state: Pick<PdvState, 'cart' | 'discountKind' | 'discountValue'>) {
  const subtotal = state.cart.reduce(
    (sum, item) => sum + item.unitPrice * item.quantity,
    0,
  )
  const rawDiscount =
    state.discountKind === 'percent'
      ? Math.round(subtotal * Math.min(state.discountValue, 100) / 100)
      : Math.round(state.discountValue)
  const discount = Math.min(subtotal, rawDiscount)
  return { subtotal, discount, total: subtotal - discount }
}
