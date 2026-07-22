import Link from 'next/link'
import {
  CalendarCheck,
  CreditCard,
  MessageCircle,
  Palette,
  PackageCheck,
  Truck,
} from 'lucide-react'
import { PLATFORM_DOMAIN } from '@/lib/platform-host'
import { PricingCards } from '@/components/site/pricing-cards'

/*
 * Blocos do site de vendas, extraídos para que a home, a página de preços e a
 * de cadastro compartilhem o MESMO conteúdo. Duplicar as features em duas
 * páginas garante que uma delas fique desatualizada.
 */

const FEATURES = [
  {
    icon: Palette,
    title: 'Com a sua marca',
    description:
      'Cores, logo, banner e seções da home configuráveis — a loja fica com a sua identidade, não com a nossa.',
  },
  {
    icon: CreditCard,
    title: 'Receba por Pix',
    description:
      'Código copia e cola em todo pedido. No plano Profissional, o Mercado Pago confirma o pagamento sozinho.',
  },
  {
    icon: Truck,
    title: 'Entregas por CEP',
    description:
      'Zonas de entrega com valor por região e hora de corte para o mesmo dia.',
  },
  {
    icon: PackageCheck,
    title: 'Estoque com validade',
    description:
      'Controle por lote com aviso de vencimento — flor parada é prejuízo que você enxerga antes.',
  },
  {
    icon: CalendarCheck,
    title: 'Eventos e workshops',
    description:
      'Publique oficinas e datas especiais com inscrição pela própria loja.',
  },
  {
    icon: MessageCircle,
    title: 'WhatsApp integrado',
    description:
      'Botão flutuante e link direto com o resumo do pedido já escrito.',
  },
] as const

const FAQ = [
  {
    q: 'Preciso saber mexer com tecnologia?',
    a: 'Não. Você cadastra os produtos como cadastraria num caderno: nome, foto, preço. O resto a plataforma resolve.',
  },
  {
    q: 'Posso usar meu próprio domínio?',
    a: `Sim, no plano Profissional você aponta www.sualoja.com.br para a sua loja. No Grátis, ela fica em sualoja.${PLATFORM_DOMAIN}.`,
  },
  {
    q: 'O dinheiro das vendas passa por vocês?',
    a: 'Não. O Pix é gerado com a SUA chave e o pagamento cai direto na sua conta. A plataforma cobra apenas a assinatura.',
  },
  {
    q: 'Posso cancelar quando quiser?',
    a: 'Sim, pelo próprio painel. A loja volta ao plano Grátis e nenhum dado é apagado.',
  },
] as const

export function PlatformFeatures() {
  return (
    <section className="mx-auto max-w-7xl px-6 py-24 md:px-12 md:py-28">
      <h2 className="text-center font-heading text-[clamp(1.75rem,4vw,2.75rem)] font-light text-texto text-balance">
        Tudo o que uma floricultura precisa para vender online
      </h2>
      <div className="mt-14 grid gap-px bg-border sm:grid-cols-2 lg:grid-cols-3">
        {FEATURES.map(({ icon: Icon, title, description }) => (
          <div key={title} className="bg-background p-8">
            <Icon className="size-5 text-dourado" strokeWidth={1.5} />
            <h3 className="mt-4 font-heading text-xl font-light text-texto">
              {title}
            </h3>
            <p className="mt-2 text-sm leading-[1.8] text-muted-foreground">
              {description}
            </p>
          </div>
        ))}
      </div>
    </section>
  )
}

export function PlatformPlans({
  proPlanPrice,
  freeMaxProducts,
  id,
}: {
  proPlanPrice: number
  freeMaxProducts: number
  id?: string
}) {
  return (
    <section id={id} className="scroll-mt-24 bg-creme-escuro py-24 md:py-28">
      <div className="mx-auto max-w-7xl px-6 md:px-12">
        <h2 className="text-center font-heading text-[clamp(1.75rem,4vw,2.75rem)] font-light text-texto text-balance">
          Planos simples, sem surpresa
        </h2>
        <p className="mx-auto mt-3 max-w-md text-center text-sm leading-[1.8] text-muted-foreground">
          Comece grátis e faça upgrade quando a loja crescer. Sem fidelidade.
        </p>
        <div className="mt-12">
          <PricingCards
            proPlanPrice={proPlanPrice}
            freeMaxProducts={freeMaxProducts}
          />
        </div>
      </div>
    </section>
  )
}

export function PlatformFaq() {
  return (
    <section className="mx-auto w-full max-w-3xl px-6 py-24 md:px-12">
      <h2 className="text-center font-heading text-[clamp(1.75rem,4vw,2.75rem)] font-light text-texto">
        Perguntas frequentes
      </h2>
      <div className="mt-10 flex flex-col gap-px bg-border">
        {FAQ.map(({ q, a }) => (
          <details key={q} className="group bg-background p-6">
            <summary className="cursor-pointer list-none text-sm font-medium text-texto">
              {q}
            </summary>
            <p className="mt-3 text-sm leading-[1.8] text-muted-foreground">{a}</p>
          </details>
        ))}
      </div>
    </section>
  )
}

/** Chamada final com fundo escuro, no mesmo padrão da vitrine. */
export function PlatformCta() {
  return (
    <section className="relative overflow-hidden bg-tinta py-24 md:py-28">
      <span
        aria-hidden
        className="pointer-events-none absolute left-1/2 top-1/2 h-[32rem] w-[32rem] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,var(--vinho)_0%,transparent_70%)] opacity-25"
      />
      <div className="relative mx-auto flex max-w-2xl flex-col items-center px-6 text-center md:px-12">
        <h2 className="font-heading text-[clamp(1.75rem,4.5vw,3rem)] font-light text-creme text-balance">
          Sua floricultura online <em className="italic text-dourado-claro">hoje</em>
        </h2>
        <p className="mt-6 max-w-md text-sm leading-[1.8] text-creme/70">
          Grátis para começar, sem cartão de crédito. Em dois minutos a loja
          está no ar com o seu endereço.
        </p>
        <Link
          href="/cadastro"
          style={{ '--fill': 'var(--vinho)' } as React.CSSProperties}
          className="btn-fill mt-10 bg-creme px-10 py-4 text-[0.6875rem] uppercase tracking-[0.15em] text-tinta transition-colors duration-500 ease-editorial hover:text-creme"
        >
          Criar minha loja
        </Link>
      </div>
    </section>
  )
}
