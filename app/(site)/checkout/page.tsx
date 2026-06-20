import type { Metadata } from 'next'
import { CheckoutForm } from '@/components/checkout/checkout-form'
import { CheckoutSummary } from '@/components/checkout/checkout-summary'

export const metadata: Metadata = {
  title: 'Finalizar pedido',
  description: 'Informe seus dados e endereço para concluir o pedido na Flora & Lis.',
}

export default function CheckoutPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:py-14">
      <header className="mb-8">
        <h1 className="font-serif text-3xl text-vinho sm:text-4xl text-balance">
          Finalizar pedido
        </h1>
        <p className="mt-2 text-muted-foreground">
          Preencha seus dados de entrega. O pagamento é feito via Pix e a
          confirmação acontece pelo WhatsApp.
        </p>
      </header>

      <div className="grid gap-10 lg:grid-cols-[1fr_22rem]">
        <CheckoutForm />
        <div className="lg:order-last">
          <CheckoutSummary />
        </div>
      </div>
    </div>
  )
}
