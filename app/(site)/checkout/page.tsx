import type { Metadata } from 'next'
import { CheckoutForm } from '@/components/checkout/checkout-form'
import { CheckoutSummary } from '@/components/checkout/checkout-summary'
import { CheckoutUpsell } from '@/components/checkout/checkout-upsell'
import { pickupPointRepository, productRepository, settingsRepository } from '@/lib/repositories'

export const metadata: Metadata = {
  title: 'Finalizar pedido',
  description: 'Informe seus dados e endereço para concluir o pedido na Flora & Lis.',
}

export const dynamic = 'force-dynamic'

export default async function CheckoutPage() {
  const [pickupPoints, suggestions, settings] = await Promise.all([
    pickupPointRepository.findAllActive().catch(() => []),
    productRepository.findAll({ onlyActive: true, onlyFeatured: true }).catch(() => []),
    settingsRepository.get().catch(() => ({ giftCardPrice: 0, deliveryFee: 0, deliveryTimeCutoffHour: 16 })),
  ])

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:py-14">
      <header className="mb-8">
        <h1 className="font-serif text-3xl text-vinho sm:text-4xl text-balance">
          Finalizar pedido
        </h1>
        <p className="mt-2 text-muted-foreground">
          Escolha entrega ou retirada. O pagamento é feito via Pix e a
          confirmação acontece pelo WhatsApp.
        </p>
      </header>

      <div className="grid gap-10 lg:grid-cols-[1fr_22rem]">
        <CheckoutForm
          pickupPoints={pickupPoints}
          giftCardPrice={settings.giftCardPrice}
          deliveryFee={settings.deliveryFee ?? 0}
          deliveryTimeCutoffHour={settings.deliveryTimeCutoffHour ?? 16}
        />
        <div className="flex flex-col gap-6 lg:order-last">
          <CheckoutSummary />
          <CheckoutUpsell products={suggestions} />
        </div>
      </div>
    </div>
  )
}
