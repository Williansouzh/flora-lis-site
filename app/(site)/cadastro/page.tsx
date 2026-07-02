import type { Metadata } from 'next'
import { StoreSignupForm } from '@/components/site/store-signup-form'

export const metadata: Metadata = {
  title: 'Crie sua floricultura online',
  description:
    'Monte a loja virtual da sua floricultura em minutos: catálogo, pedidos, Pix e entregas — grátis para começar.',
}

const PLATFORM_DOMAIN = process.env.PLATFORM_DOMAIN ?? 'floraelis.com.br'

export default function SignupPage() {
  return (
    <div className="mx-auto grid max-w-5xl gap-10 px-4 py-12 md:grid-cols-2 md:py-20">
      <div className="flex flex-col justify-center gap-4">
        <span className="text-xs font-medium uppercase tracking-[0.2em] text-primary">
          Para floriculturas
        </span>
        <h1 className="font-serif text-4xl leading-tight text-foreground md:text-5xl">
          Sua floricultura online em minutos
        </h1>
        <p className="max-w-md leading-relaxed text-muted-foreground">
          Catálogo com fotos, pedidos com Pix, cartão de mensagem, zonas de
          entrega por CEP e painel completo — tudo com a sua marca e as suas
          cores.
        </p>
        <ul className="mt-2 space-y-2 text-sm text-texto-suave">
          <li>✓ Comece grátis, sem cartão de crédito</li>
          <li>✓ Personalize cores, logo e seções da home</li>
          <li>✓ Receba pedidos pelo WhatsApp ou Mercado Pago</li>
        </ul>
      </div>
      <StoreSignupForm platformDomain={PLATFORM_DOMAIN} />
    </div>
  )
}
