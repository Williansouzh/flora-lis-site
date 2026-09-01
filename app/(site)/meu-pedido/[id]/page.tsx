import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import { orderRepository, settingsRepository } from '@/lib/repositories'
import { OrderTracker } from '@/components/site/order-tracker'
import { serverLabels } from '@/lib/i18n/server-labels'
import { apiFetch, type ApiV1RequestPath } from '@/lib/api/client'
import { getTenantHost } from '@/lib/api/public-cache'

/** Textos do rastreio — o componente é client e não pode resolvê-los. */
const TRACKER_KEYS = [
  'discount',
  'delivery',
  'total',
  'deliveryDate',
  'deliveryAddress',
  'pickupAt',
  'continue',
] as const
import { DELIVERY_TIME_WINDOWS, ORDER_STATUSES } from '@/types/order'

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

  const order = token
    ? await orderRepository.findPublic(id, token).catch(() => null)
    : null

  if (!order) {
    notFound()
  }

  // Número da loja atual (multi-tenant) para o botão de WhatsApp.
  const [settings, statusLabels, deliveryWindowLabels, trackerLabels] =
    await Promise.all([
      settingsRepository.get().catch(() => null),
      serverLabels('orders.status', ORDER_STATUSES),
      serverLabels('orders.deliveryWindow', DELIVERY_TIME_WINDOWS),
      serverLabels('orders.tracker', TRACKER_KEYS),
    ])
  const realtimeTicket = await apiFetch<{ ticket: string }>(
    `/orders/${encodeURIComponent(id)}/realtime-ticket` as ApiV1RequestPath,
    { query: { token }, host: await getTenantHost() },
  ).then((result) => result.ticket).catch(() => null)

  return (
    <OrderTracker
      order={order}
      whatsappNumber={settings?.whatsappNumber}
      statusLabels={statusLabels}
      deliveryWindowLabels={deliveryWindowLabels}
      labels={trackerLabels}
      realtimeTicket={realtimeTicket}
    />
  )
}
