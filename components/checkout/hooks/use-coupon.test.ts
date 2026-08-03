import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useCheckoutUiStore } from '@/store/checkout-ui-store'
import { useCoupon } from './use-coupon'

describe('useCoupon', () => {
  beforeEach(() => useCheckoutUiStore.setState({ couponCode: null, couponDiscount: 0 }))

  it('normaliza o código e aplica somente o desconto calculado pelo servidor', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ discountAmount: 1250, coupon: { code: 'FLORA10' } }),
    }))
    const { result } = renderHook(() => useCoupon(12500))
    act(() => result.current.setCouponInput(' flora10 '))
    await act(() => result.current.applyCoupon())

    expect(fetch).toHaveBeenCalledWith('/api/coupons/validate?code=FLORA10&subtotal=12500')
    expect(result.current.couponStatus).toBe('applied')
    expect(useCheckoutUiStore.getState()).toMatchObject({ couponCode: 'FLORA10', couponDiscount: 1250 })
  })

  it('não altera o checkout quando o servidor recusa o cupom', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: false,
      json: () => Promise.resolve({ message: ['Cupom expirado.', 'Escolha outro.'] }),
    }))
    const { result } = renderHook(() => useCoupon(10000))
    act(() => result.current.setCouponInput('expirado'))
    await act(() => result.current.applyCoupon())

    expect(result.current.couponStatus).toBe('error')
    expect(result.current.couponError).toBe('Cupom expirado. Escolha outro.')
    expect(useCheckoutUiStore.getState().couponDiscount).toBe(0)
  })

  it('recupera de falha de rede e permite limpar o estado', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')))
    const { result } = renderHook(() => useCoupon(10000))
    act(() => result.current.setCouponInput('teste'))
    await act(() => result.current.applyCoupon())
    expect(result.current.couponError).toBe('Não foi possível validar o cupom.')

    useCheckoutUiStore.setState({ couponCode: 'OLD', couponDiscount: 500 })
    act(() => result.current.removeCoupon())
    expect(result.current.couponStatus).toBe('idle')
    expect(useCheckoutUiStore.getState()).toMatchObject({ couponCode: null, couponDiscount: 0 })
  })
})
