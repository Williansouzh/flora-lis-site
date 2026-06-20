import 'server-only'
import { productRepository, orderRepository } from '@/lib/repositories'
import type { CreateOrderPayload } from '@/lib/validations/checkout'
import type { Order, OrderItem } from '@/types/order'

/**
 * Cria um pedido com segurança: os preços enviados pelo cliente NUNCA são
 * confiáveis. Recalculamos cada valor a partir do repositório de produtos
 * (fonte da verdade), validando estoque e produto ativo. Isso evita
 * manipulação de preços via requisições forjadas.
 */
export async function createOrder(payload: CreateOrderPayload): Promise<Order> {
  if (payload.items.length === 0) {
    throw new OrderError('O carrinho está vazio.')
  }

  const items: OrderItem[] = []
  let subtotal = 0
  let total = 0

  for (const requested of payload.items) {
    const product = await productRepository.findById(requested.productId)
    if (!product || !product.isActive) {
      throw new OrderError(`Produto indisponível: ${requested.name}.`)
    }
    if (requested.quantity > product.stock) {
      throw new OrderError(
        `Estoque insuficiente para ${product.name}. Disponível: ${product.stock}.`,
      )
    }

    const original = product.price
    const effective = product.discountPrice ?? product.price

    subtotal += original * requested.quantity
    total += effective * requested.quantity

    items.push({
      productId: product.id,
      name: product.name,
      unitPrice: effective,
      quantity: requested.quantity,
    })
  }

  const discount = subtotal - total

  return orderRepository.create({
    items,
    subtotal,
    discount,
    total,
    customerName: payload.customerName,
    customerPhone: payload.customerPhone,
    address: payload.address,
    deliveryDate: payload.deliveryDate || undefined,
    paymentMethod: 'pix',
  })
}

/** Erro de negócio do checkout (mensagem segura para exibir ao usuário). */
export class OrderError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'OrderError'
  }
}
