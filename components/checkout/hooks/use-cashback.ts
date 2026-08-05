import { useEffect, useState } from 'react'
import { useCheckoutUiStore } from '@/store/checkout-ui-store'

export interface CheckoutWallet {
  cashbackBalance: number
  minRedemption: number
  maxPercentOfOrder: number
  tierDiscountPercent: number
  tierFreeShipping: boolean
  tierName: string | null
}

/**
 * Saldo de cashback no checkout.
 *
 * O valor escolhido aqui é apenas um PEDIDO: a API revalida contra o saldo
 * real, o mínimo de resgate e o teto por pedido, e o pedido gravado registra o
 * que de fato foi aplicado. Confiar no número do cliente seria deixá-lo
 * escolher o próprio desconto.
 *
 * A carteira só existe para quem está logado — o endpoint responde `null` para
 * visitante, e a seção nem aparece.
 */
export function useCashback(payable: number) {
  const setCashbackUsed = useCheckoutUiStore((s) => s.setCashbackUsed)
  const [wallet, setWallet] = useState<CheckoutWallet | null>(null)
  const [enabled, setEnabled] = useState(false)

  useEffect(() => {
    let active = true
    fetch('/api/loyalty/wallet')
      .then((response) => (response.ok ? response.json() : { wallet: null }))
      .then((data: { wallet: CheckoutWallet | null }) => {
        if (active) setWallet(data.wallet)
      })
      .catch(() => {
        // Sem carteira o checkout segue exatamente como antes.
        if (active) setWallet(null)
      })
    return () => {
      active = false
    }
  }, [])

  /*
   * Quanto dá para usar AGORA: nunca mais que o saldo, nunca mais que o teto
   * por pedido. Recalculado a cada mudança do valor a pagar — mexer no
   * carrinho não pode deixar um resgate maior que o pedido pendurado.
   */
  const available = wallet?.cashbackBalance ?? 0
  const usable = wallet
    ? Math.max(
        0,
        Math.min(available, Math.floor((payable * wallet.maxPercentOfOrder) / 100)),
      )
    : 0
  const canUse = Boolean(wallet) && available >= (wallet?.minRedemption ?? 0) && usable > 0

  useEffect(() => {
    setCashbackUsed(enabled && canUse ? usable : 0)
  }, [enabled, canUse, usable, setCashbackUsed])

  return { wallet, canUse, usable, enabled, setEnabled }
}
