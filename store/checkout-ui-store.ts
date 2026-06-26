'use client'

import { create } from 'zustand'

/**
 * Estado de UI do checkout compartilhado entre o formulário e o resumo (ex.:
 * refletir a taxa do cartão no total). Não persiste — é só da sessão de compra.
 */
import { GIFT_CARD_PRICE } from '@/lib/constants'

interface CheckoutUiState {
  giftCardEnabled: boolean
  setGiftCardEnabled: (value: boolean) => void
  giftCardPrice: number
  setGiftCardPrice: (price: number) => void
}

export const useCheckoutUiStore = create<CheckoutUiState>((set) => ({
  giftCardEnabled: false,
  setGiftCardEnabled: (giftCardEnabled) => set({ giftCardEnabled }),
  /** Inicializado com o valor env; o checkout-form sobrescreve com o do servidor. */
  giftCardPrice: GIFT_CARD_PRICE,
  setGiftCardPrice: (giftCardPrice) => set({ giftCardPrice }),
}))
