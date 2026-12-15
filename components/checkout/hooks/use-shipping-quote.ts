import { useEffect, useState } from 'react'
import type { ShippingQuote } from '@/types/shipping'

export interface ShippingQuoteState {
  status: 'idle' | 'loading' | 'ready'
  quote: ShippingQuote | null
}

const IDLE: ShippingQuoteState = { status: 'idle', quote: null }
const LOADING: ShippingQuoteState = { status: 'loading', quote: null }

/**
 * Cotação do frete nacional (Melhor Envio) para o CEP e o carrinho. Roda só na
 * entrega e com 8 dígitos. Qualquer falha vira "sem frete nacional": o checkout
 * segue com a entrega local da loja, nunca trava por causa da cotação. A API
 * recota no servidor ao criar o pedido, então este valor é só de exibição.
 */
export function useShippingQuote(
  zipCode: string | undefined,
  items: ReadonlyArray<{ productId: string; quantity: number }>,
  enabled: boolean,
): ShippingQuoteState {
  const digits = (zipCode ?? '').replace(/\D/g, '')
  const cartKey = items.map((item) => `${item.productId}:${item.quantity}`).join(',')
  // Chave do pedido de cotação: muda com o CEP ou com o conteúdo do carrinho.
  const requestKey = enabled && digits.length === 8 && items.length > 0 ? `${digits}|${cartKey}` : null
  const [result, setResult] = useState<{ key: string; quote: ShippingQuote | null } | null>(null)

  useEffect(() => {
    if (!requestKey) return
    const [zip, cart] = requestKey.split('|') as [string, string]
    const controller = new AbortController()
    fetch('/api/shipping/quote', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        zipCode: zip,
        items: cart.split(',').map((entry) => {
          const [productId, quantity] = entry.split(':')
          return { productId, quantity: Number(quantity) }
        }),
      }),
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(20_000)]),
    })
      .then((response) => (response.ok ? (response.json() as Promise<ShippingQuote>) : null))
      .then((quote) => setResult({ key: requestKey, quote: quote && typeof quote.available === 'boolean' ? quote : null }))
      .catch(() => {
        if (!controller.signal.aborted) setResult({ key: requestKey, quote: null })
      })
    return () => controller.abort()
  }, [requestKey])

  if (!requestKey) return IDLE
  if (result?.key !== requestKey) return LOADING
  return result.quote ? { status: 'ready', quote: result.quote } : { status: 'ready', quote: null }
}
