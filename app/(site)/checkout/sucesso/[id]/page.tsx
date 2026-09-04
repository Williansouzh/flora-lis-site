import { notFound } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import { checkoutLabelsFrom } from '@/lib/i18n/checkout-labels-resolve'
import type { Metadata } from 'next'
import {
  orderRepository,
  settingsRepository,
  tenantRepository,
} from '@/lib/repositories'
import { STORE_NAME } from '@/lib/constants'
import { OrderConfirmation } from '@/components/checkout/order-confirmation'

export const metadata: Metadata = {
  title: 'Pedido confirmado',
  robots: { index: false },
}

export const dynamic = 'force-dynamic'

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

  // Dados de pagamento/contato DA LOJA (multi-tenant).
  const [settings, store] = await Promise.all([
    settingsRepository.get().catch(() => null),
    tenantRepository.current().catch(() => null),
  ])
  const tco = await getTranslations('orders.checkout')

  return (
    <OrderConfirmation
      labels={checkoutLabelsFrom(tco, tco.raw)}
      order={order}
      store={{
        storeName: store?.name ?? STORE_NAME,
        whatsappNumber: settings?.whatsappNumber,
        pixKey: settings?.pixKey,
        pixReceiverName: settings?.pixReceiverName,
      }}
    />
  )
}
