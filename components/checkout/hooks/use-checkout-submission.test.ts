import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useCartStore } from '@/store/cart-store'
import type { CheckoutFormValues } from '@/lib/validations/checkout'
import { useCheckoutSubmission } from './use-checkout-submission'

const push = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }))

const values = {
  customerName: 'Ana',
  customerPhone: '(85) 99999-9999',
  deliveryMethod: 'retirada',
  pickupPointId: 'point-1',
  deliveryTimeWindow: null,
  giftCardEnabled: false,
} as CheckoutFormValues

const item = {
  productId: 'product-1',
  slug: 'rosas',
  name: 'Rosas',
  variantLabel: 'Grande',
  unitPrice: 12000,
  quantity: 2,
  stock: 5,
  image: '/rosas.jpg',
}

describe('useCheckoutSubmission', () => {
  const setError = vi.fn()
  const randomUUID = vi.fn()

  beforeEach(() => {
    setError.mockReset()
    push.mockReset()
    randomUUID.mockReset()
    randomUUID.mockReturnValueOnce('11111111-1111-4111-8111-111111111111')
      .mockReturnValueOnce('22222222-2222-4222-8222-222222222222')
    vi.stubGlobal('crypto', { randomUUID })
    useCartStore.setState({ items: [item] })
  })

  it('fails locally without sending an empty cart', async () => {
    useCartStore.setState({ items: [] })
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const { result } = renderHook(() => useCheckoutSubmission(setError, null))

    await act(() => result.current(values))

    expect(fetchMock).not.toHaveBeenCalled()
    expect(setError).toHaveBeenCalledWith('root', { message: 'Seu carrinho está vazio.' })
  })

  it('sends only order fields, applies coupon and navigates with an encoded token', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      status: 201,
      json: () => Promise.resolve({ order: { id: 'order-1', accessToken: 'a/b+c' } }),
    }))
    const { result } = renderHook(() => useCheckoutSubmission(setError, 'FLORA10'))

    await act(() => result.current(values))

    expect(fetch).toHaveBeenCalledWith('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...values,
        idempotencyKey: '11111111-1111-4111-8111-111111111111',
        items: [{
          productId: 'product-1', name: 'Rosas', variantLabel: 'Grande',
          unitPrice: 12000, quantity: 2,
        }],
        couponCode: 'FLORA10',
      }),
    })
    expect(push).toHaveBeenCalledWith('/checkout/sucesso/order-1?token=a%2Fb%2Bc')
  })

  it('rotates the idempotency key after a definitive 4xx rejection', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: false,
      status: 409,
      json: () => Promise.resolve({ error: 'Estoque insuficiente.' }),
    }))
    const { result } = renderHook(() => useCheckoutSubmission(setError, null))

    await act(() => result.current(values))
    await act(() => result.current(values))

    expect(randomUUID).toHaveBeenCalledTimes(2)
    expect(setError).toHaveBeenLastCalledWith('root', { message: 'Estoque insuficiente.' })
  })

  it('reuses the idempotency key after ambiguous 5xx and supplies a safe message', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: false,
      status: 503,
      json: () => Promise.resolve({}),
    }))
    const { result } = renderHook(() => useCheckoutSubmission(setError, null))

    await act(() => result.current(values))
    await act(() => result.current(values))

    expect(randomUUID).toHaveBeenCalledTimes(1)
    expect(setError).toHaveBeenLastCalledWith('root', {
      message: 'Não foi possível concluir o pedido.',
    })
  })

  it('keeps retry identity on network failure', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')))
    const { result } = renderHook(() => useCheckoutSubmission(setError, null))

    await act(() => result.current(values))
    await act(() => result.current(values))

    expect(randomUUID).toHaveBeenCalledTimes(1)
    expect(setError).toHaveBeenLastCalledWith('root', {
      message: 'Erro de conexão. Tente novamente.',
    })
  })

  it('supports orders without a public token', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      status: 201,
      json: () => Promise.resolve({ order: { id: 'order-2' } }),
    }))
    const { result } = renderHook(() => useCheckoutSubmission(setError, null))

    await act(() => result.current(values))

    expect(push).toHaveBeenCalledWith('/checkout/sucesso/order-2?token=')
  })
})
