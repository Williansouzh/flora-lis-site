'use client'

import { create } from 'zustand'

import { GIFT_CARD_PRICE } from '@/lib/constants'

interface CheckoutUiState {
  giftCardEnabled: boolean
  setGiftCardEnabled: (value: boolean) => void
  giftCardPrice: number
  setGiftCardPrice: (price: number) => void
  deliveryFee: number
  setDeliveryFee: (fee: number) => void
  couponDiscount: number
  setCouponDiscount: (discount: number) => void
  couponCode: string | null
  setCouponCode: (code: string | null) => void
  /**
   * Cashback que o cliente escolheu usar, em centavos. É só o PEDIDO dele: a
   * API revalida contra o saldo real e o teto por pedido antes de aplicar.
   */
  cashbackUsed: number
  setCashbackUsed: (cents: number) => void
}

export const useCheckoutUiStore = create<CheckoutUiState>((set) => ({
  giftCardEnabled: false,
  setGiftCardEnabled: (giftCardEnabled) => set({ giftCardEnabled }),
  giftCardPrice: GIFT_CARD_PRICE,
  setGiftCardPrice: (giftCardPrice) => set({ giftCardPrice }),
  deliveryFee: 0,
  setDeliveryFee: (deliveryFee) => set({ deliveryFee }),
  couponDiscount: 0,
  setCouponDiscount: (couponDiscount) => set({ couponDiscount }),
  couponCode: null,
  setCouponCode: (couponCode) => set({ couponCode }),
  cashbackUsed: 0,
  setCashbackUsed: (cashbackUsed) => set({ cashbackUsed }),
}))
