import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import { orderRepository } from '@/lib/repositories'
import { OrderTracker } from '@/components/site/order-tracker'

export const metadata: Metadata = {
  title: 'Acompanhar pedido',
  robots: { index: false },
}

export const dynamic = 'force-dynamic'

export default async function OrderTrackingPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ token?: string }>
}) {
  const { id } = await params
  const { token } = await searchParams

  const order = token ? await orderRepository.findPublic(id, token).catch(() => null) : null

  if (!order) {
    notFound()
  }

  return <OrderTracker order={order} />
}
