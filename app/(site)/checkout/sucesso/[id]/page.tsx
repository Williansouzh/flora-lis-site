import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import { orderRepository } from '@/lib/repositories'
import { getPixInfo } from '@/lib/services/pix.service'
import { OrderConfirmation } from '@/components/checkout/order-confirmation'

export const metadata: Metadata = {
  title: 'Pedido confirmado',
  robots: { index: false },
}

export default async function CheckoutSuccessPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ token?: string }>
}) {
  const { id } = await params
  const { token } = await searchParams

  // A leitura pública do pedido exige o token devolvido no checkout —
  // o id sozinho não dá acesso aos dados do cliente.
  const order = token ? await orderRepository.findPublic(id, token) : null

  if (!order) {
    notFound()
  }

  return <OrderConfirmation order={order} pix={getPixInfo()} />
}
