import { useRef } from 'react'
import { useRouter } from 'next/navigation'
import type { UseFormSetError } from 'react-hook-form'
import type { CheckoutFormValues } from '@/lib/validations/checkout'
import { useCartStore } from '@/store/cart-store'
import { useCheckoutUiStore } from '@/store/checkout-ui-store'

export function useCheckoutSubmission(
  setError: UseFormSetError<CheckoutFormValues>,
  appliedCode: string | null,
) {
  const router = useRouter()
  const items = useCartStore((state) => state.items)
  // Só um PEDIDO de uso: a API revalida contra o saldo real antes de aplicar.
  const cashbackUsed = useCheckoutUiStore((state) => state.cashbackUsed)
  const idempotencyKey = useRef<string | null>(null)

  return async (values: CheckoutFormValues) => {
    if (items.length === 0) {
      setError('root', { message: 'Seu carrinho está vazio.' })
      return
    }

    idempotencyKey.current ??= crypto.randomUUID()
    const payload = {
      ...values,
      idempotencyKey: idempotencyKey.current,
      items: items.map((item) => ({
        productId: item.productId,
        name: item.name,
        variantLabel: item.variantLabel,
        unitPrice: item.unitPrice,
        quantity: item.quantity,
      })),
      couponCode: appliedCode ?? undefined,
      useCashback: cashbackUsed > 0 ? cashbackUsed : undefined,
    }

    try {
      const response = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await response.json()
      if (!response.ok) {
        // 4xx rejeita a tentativa; 5xx é ambíguo e precisa reutilizar a chave.
        if (response.status < 500) idempotencyKey.current = null
        setError('root', {
          message: data.error ?? 'Não foi possível concluir o pedido.',
        })
        return
      }
      const token = encodeURIComponent(data.order.accessToken ?? '')
      router.push(`/checkout/sucesso/${data.order.id}?token=${token}`)
    } catch {
      setError('root', { message: 'Erro de conexão. Tente novamente.' })
    }
  }
}
