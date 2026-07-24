import { useState } from 'react'
import { useCheckoutUiStore } from '@/store/checkout-ui-store'

export type CouponStatus = 'idle' | 'loading' | 'applied' | 'error'

/**
 * Aplicação de cupom no checkout: valida no servidor com o subtotal atual e
 * publica desconto/código no store da UI (o resumo do pedido lê de lá).
 */
export function useCoupon(subtotal: number) {
  const setCouponDiscount = useCheckoutUiStore((s) => s.setCouponDiscount)
  const setCouponCode = useCheckoutUiStore((s) => s.setCouponCode)

  const [couponInput, setCouponInput] = useState('')
  const [couponStatus, setCouponStatus] = useState<CouponStatus>('idle')
  const [couponError, setCouponError] = useState<string | null>(null)
  const [appliedCode, setAppliedCode] = useState<string | null>(null)

  async function applyCoupon() {
    const code = couponInput.trim().toUpperCase()
    if (!code) return
    setCouponStatus('loading')
    setCouponError(null)
    try {
      const res = await fetch(`/api/coupons/validate?code=${encodeURIComponent(code)}&subtotal=${subtotal}`)
      const data = await res.json()
      if (!res.ok) {
        const msg = data.message ?? data.error ?? 'Cupom inválido.'
        setCouponError(Array.isArray(msg) ? msg.join(' ') : msg)
        setCouponStatus('error')
        return
      }
      setCouponDiscount(data.discountAmount)
      setCouponCode(data.coupon.code)
      setAppliedCode(data.coupon.code)
      setCouponStatus('applied')
    } catch {
      setCouponError('Não foi possível validar o cupom.')
      setCouponStatus('error')
    }
  }

  function removeCoupon() {
    setCouponDiscount(0)
    setCouponCode(null)
    setAppliedCode(null)
    setCouponInput('')
    setCouponStatus('idle')
    setCouponError(null)
  }

  return {
    couponInput,
    setCouponInput,
    couponStatus,
    couponError,
    appliedCode,
    applyCoupon,
    removeCoupon,
  }
}
