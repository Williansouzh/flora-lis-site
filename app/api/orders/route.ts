import { NextResponse } from 'next/server'
import { createOrderSchemaFor } from '@/lib/validations/checkout'
import { apiFetch, ApiError } from '@/lib/api/client'
import { apiErrorMessage } from '@/lib/api/error-message'
import { orderRepository, settingsRepository } from '@/lib/repositories'
import { withAdminSession } from '@/lib/api/route-helpers'
import { freezeOrderFields } from '@/types/order-fields'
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

  /*
   * A configuração dos campos extras vem do SERVIDOR, não do payload: é ela
   * que decide o que é obrigatório e o que pode ser gravado no pedido. Aceitar
   * a lista enviada pelo navegador deixaria qualquer cliente desativar uma
   * exigência da loja ou inventar campos.
   */
  const orderFields = await settingsRepository
    .get()
    .then((settings) => settings.orderFields)
    .catch(() => undefined)

  const parsed = createOrderSchemaFor(orderFields).safeParse(body)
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
    shipping,
    pickupPointId,
    buyerDocument,
    couponCode,
    useCashback,
    idempotencyKey,
    extraFields,
    ...rest
  } = parsed.data

  // Congela rótulo + valor dos campos de grupos LIGADOS; o resto do que veio
  // no payload é descartado aqui.
  const frozenFields = freezeOrderFields(orderFields, extraFields)

  // Cartão só vai para a API quando habilitado e com mensagem.
  const cleanGiftCard =
    giftCardEnabled && giftCard?.message?.trim()
      ? {
          message: giftCard.message.trim(),
          from: giftCard.from?.trim() || undefined,
          to: giftCard.to?.trim() || undefined,
          templateId: giftCard.templateId || undefined,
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
        // Frete nacional só na entrega e só quando há opção escolhida; sem ela vale a entrega local.
        // O preço não vem do navegador: a API recota e confere a opção.
        ...(rest.deliveryMethod === 'entrega' && shipping?.serviceId
          ? {
              shipping: {
                serviceId: shipping.serviceId,
                document: (shipping.document ?? '').replace(/\D/g, ''),
              },
            }
          : {}),
        // CPF/CNPJ de quem compra, para a nota: a API exige quando a loja emite e descarta quando não.
        ...(rest.deliveryMethod === 'entrega' && buyerDocument
          ? { buyerDocument: buyerDocument.replace(/\D/g, '') }
          : {}),
        ...(cleanGiftCard ? { giftCard: cleanGiftCard } : {}),
        ...(couponCode ? { couponCode: couponCode.toUpperCase() } : {}),
        ...(useCashback ? { useCashback } : {}),
        ...(idempotencyKey ? { idempotencyKey } : {}),
        ...(frozenFields.length ? { extraFields: frozenFields } : {}),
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
      return NextResponse.json({ error: apiErrorMessage(error) }, { status })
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
