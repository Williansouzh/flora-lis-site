import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import { orderRepository, settingsRepository } from '@/lib/repositories'
import { OrderTracker } from '@/components/site/order-tracker'
import { getTranslations } from 'next-intl/server'
import { serverLabels, type Labels } from '@/lib/i18n/server-labels'
import { TRACKER_KEYS, type TrackerKey } from '@/lib/i18n/tracker-labels'
import { apiFetch, type ApiV1RequestPath } from '@/lib/api/client'
import { getTenantHost } from '@/lib/api/public-cache'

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
      resolveTrackerLabels(),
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

/**
 * Textos do rastreio — o componente é client e não pode resolvê-los. Vão crus
 * (`t.raw`) porque alguns levam `{valor}` que só o cliente conhece (o
 * relógio do prazo de aprovação); `interpolate` completa do outro lado.
 */
async function resolveTrackerLabels(): Promise<Labels<TrackerKey>> {
  const t = await getTranslations('orders.tracker')
  return Object.fromEntries(
    TRACKER_KEYS.map((key) => [key, String(t.raw(key))]),
  ) as Labels<TrackerKey>
}
