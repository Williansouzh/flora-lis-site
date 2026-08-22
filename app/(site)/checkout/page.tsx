import type { Metadata } from 'next'
import { CheckoutForm } from '@/components/checkout/checkout-form'
import { CheckoutSummary } from '@/components/checkout/checkout-summary'
import { CheckoutUpsell } from '@/components/checkout/checkout-upsell'
import { pickupPointRepository, productRepository, settingsRepository } from '@/lib/repositories'
import { FunnelTracker } from '@/components/site/funnel-tracker'
import { serverLabels } from '@/lib/i18n/server-labels'
import { DELIVERY_TIME_WINDOWS } from '@/types/order'

export const metadata: Metadata = {
  title: 'Finalizar pedido',
  description: 'Informe seus dados e endereço para concluir o pedido na Flora & Lis.',
}

export const dynamic = 'force-dynamic'

export default async function CheckoutPage() {
  const [pickupPoints, suggestions, settings, deliveryWindowLabels] =
    await Promise.all([
      pickupPointRepository.findAllActive().catch(() => []),
      productRepository.findAll({ onlyActive: true, onlyFeatured: true }).catch(() => []),
      settingsRepository
        .get()
        .catch(() => ({ giftCardPrice: 0, deliveryFee: 0, deliveryTimeCutoffHour: 16, orderFields: undefined, theme: undefined })),
      serverLabels('orders.deliveryWindow', DELIVERY_TIME_WINDOWS),
    ])

  return (
    // `checkout-page`: escopo do refinamento premium (globals.css). O padding
    // inferior extra no mobile abre espaço para o botão fixo no rodapé.
    <div className="checkout-page min-h-dvh">
      <FunnelTracker event="begin_checkout" />
      <div className="mx-auto max-w-6xl px-4 py-12 pb-28 sm:py-14 lg:pb-14">
        <header className="mb-4">
          <h1 className="font-serif text-3xl font-light text-vinho text-balance sm:text-4xl">
            Finalizar pedido
          </h1>
          <p className="mt-2 text-muted-foreground">
            Escolha entrega ou retirada. O pagamento é feito via Pix e a
            confirmação acontece pelo WhatsApp.
          </p>
        </header>

        {/* Linha decorativa em gradiente — detalhe de acabamento. */}
        <div className="checkout-rule mb-10" aria-hidden />

        <div className="grid gap-10 lg:grid-cols-[1fr_22rem]">
          <div className="flex flex-col">
            <CheckoutForm
              pickupPoints={pickupPoints}
              giftCardPrice={settings.giftCardPrice}
              deliveryFee={settings.deliveryFee ?? 0}
              deliveryTimeCutoffHour={settings.deliveryTimeCutoffHour ?? 16}
              orderFields={settings.orderFields}
              buttonLoaderStyle={settings.theme?.buttonLoaderStyle}
              deliveryWindowLabels={deliveryWindowLabels}
            />
          </div>

          {/* Resumo: sticky no desktop; no mobile vai para o topo (order-first)
              como accordion recolhível (ver CheckoutSummary). */}
          <div className="flex flex-col gap-6 max-lg:order-first lg:sticky lg:top-24 lg:self-start">
            <CheckoutSummary />
            <CheckoutUpsell products={suggestions} />
          </div>
        </div>
      </div>
    </div>
  )
}
