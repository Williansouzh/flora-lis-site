import { NextResponse } from 'next/server'
import { createOrderSchema } from '@/lib/validations/checkout'
import { apiFetch, ApiError } from '@/lib/api/client'
import { orderRepository } from '@/lib/repositories'
import { withAdminSession } from '@/lib/api/route-helpers'
import type { Order } from '@/types/order'

/**
 * Checkout (público). Valida o payload e encaminha para a API, que recalcula
 * os preços a partir do catálogo. Se houver sessão de cliente (cookie), o
 * pedido é vinculado à conta — o `apiFetch` repassa o token automaticamente.
 */
export async function POST(request: Request) {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Corpo inválido.' }, { status: 400 })
  }

  const parsed = createOrderSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Dados inválidos.', issues: parsed.error.flatten() },
      { status: 422 },
    )
  }

  const {
    items,
    giftCardEnabled,
    giftCard,
    address,
    pickupPointId,
    couponCode,
    idempotencyKey,
    ...rest
  } = parsed.data

  // Cartão só vai para a API quando habilitado e com mensagem.
  const cleanGiftCard =
    giftCardEnabled && giftCard?.message?.trim()
      ? {
          message: giftCard.message.trim(),
          from: giftCard.from?.trim() || undefined,
          to: giftCard.to?.trim() || undefined,
        }
      : undefined

  try {
    const { order } = await apiFetch<{ order: Order }>('/orders', {
      method: 'POST',
      auth: 'customer',
      body: {
        ...rest, // customerName, customerPhone, deliveryDate, deliveryTimeWindow, deliveryMethod
        // Endereço só na entrega; ponto só na retirada.
        ...(rest.deliveryMethod === 'retirada'
          ? { pickupPointId }
          : { address }),
        ...(cleanGiftCard ? { giftCard: cleanGiftCard } : {}),
        ...(couponCode ? { couponCode: couponCode.toUpperCase() } : {}),
        ...(idempotencyKey ? { idempotencyKey } : {}),
        // A API recalcula o preço: só produto, variação e quantidade são confiáveis.
        items: items.map((i) => ({
          productId: i.productId,
          quantity: i.quantity,
          ...(i.variantLabel ? { variantLabel: i.variantLabel } : {}),
        })),
      },
    })
    return NextResponse.json({ order }, { status: 201 })
  } catch (error) {
    if (error instanceof ApiError) {
      const status = error.status === 401 ? 409 : error.status
      return NextResponse.json({ error: error.message }, { status })
    }
    console.error('Erro ao criar pedido:', error)
    return NextResponse.json(
      { error: 'Não foi possível criar o pedido.' },
      { status: 500 },
    )
  }
}

/** Número da query string, ou undefined se ausente/inválido. */
function numParam(raw: string | null): number | undefined {
  if (raw == null || raw === '') return undefined
  const n = Number(raw)
  return Number.isFinite(n) && n >= 0 ? n : undefined
}

/** Lista paginada de pedidos (somente admin). */
export const GET = withAdminSession(({ request }) => {
  const { searchParams } = new URL(request.url)
  return orderRepository.findAllPaginated({
    page: Number(searchParams.get('page') ?? '1'),
    limit: Number(searchParams.get('limit') ?? '20'),
    status: (searchParams.get('status') as Order['status'] | null) ?? undefined,
    search: searchParams.get('search') ?? undefined,
    minTotal: numParam(searchParams.get('minTotal')),
    maxTotal: numParam(searchParams.get('maxTotal')),
  })
})
