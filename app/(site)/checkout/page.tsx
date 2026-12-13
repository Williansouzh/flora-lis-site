import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import { checkoutLabelsFrom } from '@/lib/i18n/checkout-labels-resolve'
import { CheckoutForm } from '@/components/checkout/checkout-form'
import { CheckoutSummary } from '@/components/checkout/checkout-summary'
import { CheckoutUpsell } from '@/components/checkout/checkout-upsell'
import {
  pickupPointRepository,
  productRepository,
  settingsRepository,
} from '@/lib/repositories'
import { FunnelTracker } from '@/components/site/funnel-tracker'
import { serverLabels } from '@/lib/i18n/server-labels'
import { DELIVERY_TIME_WINDOWS } from '@/types/order'
import { activeGiftCardTemplates } from '@/types/gift-card'
import { deepAccentFrom } from '@/lib/flower-theme'

export const metadata: Metadata = {
  title: 'Finalizar pedido',
  description:
    'Informe seus dados e endereço para concluir o pedido na Flora & Lis.',
}

export const dynamic = 'force-dynamic'

export default async function CheckoutPage() {
  const [pickupPoints, suggestions, settings, deliveryWindowLabels] =
    await Promise.all([
      pickupPointRepository.findAllActive().catch(() => []),
      productRepository
        .findAll({ onlyActive: true, onlyFeatured: true })
        .catch(() => []),
      settingsRepository.get().catch(() => ({
        giftCardPrice: 0,
        deliveryFee: 0,
        deliveryTimeCutoffHour: 16,
        orderFields: undefined,
        theme: undefined,
      })),
      serverLabels('orders.deliveryWindow', DELIVERY_TIME_WINDOWS),
    ])
  const tco = await getTranslations('orders.checkout')
  const checkoutLabels = checkoutLabelsFrom(tco, tco.raw)

  return (
    // `checkout-page`: escopo do refinamento premium (globals.css). O padding
    // inferior extra no mobile abre espaço para o botão fixo no rodapé.
    <div className="checkout-page min-h-dvh overflow-x-clip">
      <FunnelTracker event="begin_checkout" />
      <div className="mx-auto max-w-6xl px-4 py-6 pb-28 sm:py-12 lg:py-14 lg:pb-14">
        <header className="mb-4">
          <h1 className="font-serif text-2xl font-light text-vinho text-balance sm:text-4xl">
            {tco('title')}
          </h1>
          <p className="mt-1.5 text-sm text-muted-foreground sm:mt-2 sm:text-base">{tco('subtitle')}</p>
        </header>

        {/* Linha decorativa em gradiente — detalhe de acabamento. */}
        <div className="checkout-rule mb-6 sm:mb-10" aria-hidden />

        <div className="grid gap-6 sm:gap-8 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start lg:gap-10">
          {/* Resumo: no mobile fica no topo (recolhido) sem empurrar o formulário;
              no desktop ocupa a coluna direita. */}
          <div className="min-w-0 order-1 lg:col-start-2 lg:row-start-1">
            <CheckoutSummary labels={checkoutLabels} />
          </div>

          <div className="flex min-w-0 flex-col order-2 lg:col-start-1 lg:row-start-1 lg:row-span-2">
            <CheckoutForm
              pickupPoints={pickupPoints}
              giftCardPrice={settings.giftCardPrice}
              giftCardStageAccent={deepAccentFrom(settings.theme?.primaryColor)}
              giftCardTemplates={activeGiftCardTemplates(
                'giftCardTemplates' in settings ? settings.giftCardTemplates : undefined,
              )}
              deliveryFee={settings.deliveryFee ?? 0}
              deliveryTimeCutoffHour={settings.deliveryTimeCutoffHour ?? 16}
              orderFields={settings.orderFields}
              buttonLoaderStyle={settings.theme?.buttonLoaderStyle}
              deliveryWindowLabels={deliveryWindowLabels}
              labels={checkoutLabels}
            />
          </div>

          {/* Sugestões: no mobile ficam abaixo do formulário para não empurrar
              os campos para baixo da dobra; no desktop acompanham o resumo. */}
          <div className="min-w-0 order-3 lg:col-start-2 lg:row-start-2">
            <CheckoutUpsell
              products={suggestions}
              labels={{
                title: tco('upsell.title'),
                subtitle: tco('upsell.subtitle'),
              }}
            />
          </div>
        </div>
      </div>
    </div>
  )
}
