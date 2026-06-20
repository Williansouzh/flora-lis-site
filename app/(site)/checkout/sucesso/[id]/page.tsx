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
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const order = await orderRepository.findById(id)

  if (!order) {
    notFound()
  }

  return <OrderConfirmation order={order} pix={getPixInfo()} />
}
