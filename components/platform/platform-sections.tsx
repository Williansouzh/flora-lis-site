import Link from 'next/link'
import {
  CalendarCheck,
  CreditCard,
  MessageCircle,
  Palette,
  PackageCheck,
  Truck,
} from 'lucide-react'
import { PLATFORM_BASE, PLATFORM_DOMAIN } from '@/lib/platform-host'
import { PricingCards } from '@/components/site/pricing-cards'
import type { TenantPlan } from '@/lib/repositories/tenant.repository.api'

/*
 * Blocos do site de vendas, extraídos para que a home, a página de preços e a
 * de cadastro compartilhem o MESMO conteúdo. Duplicar as features em duas
 * páginas garante que uma delas fique desatualizada.
 */

/*
 * Cada item responde "e daí?" — o benefício para a floricultura, não a
 * funcionalidade. "Código copia e cola em todo pedido" descreve o software;
 * "seu cliente paga em segundos e o dinheiro cai na SUA conta" descreve o que
 * muda na vida de quem vende flor.
 */
const FEATURES = [
  {
    icon: Palette,
    title: 'A loja é sua, não nossa',
    description:
      'Suas cores, seu logo, seu endereço. O cliente vê a sua floricultura — em nenhum canto aparece que é uma plataforma.',
  },
  {
    icon: CreditCard,
    title: 'O dinheiro cai na sua conta',
    description:
      'O Pix é gerado com a SUA chave. Não passa por nós, não fica retido, não tem repasse em 30 dias.',
  },
  {
    icon: Truck,
    title: 'Pare de combinar frete no WhatsApp',
    description:
      'Cada bairro com o seu valor e a hora limite para entregar hoje. O cliente já vê quanto custa antes de perguntar.',
  },
  {
    icon: PackageCheck,
    title: 'Enxergue a flor antes de ela murchar',
    description:
      'Controle por lote com aviso de vencimento. Flor parada vira prejuízo que você descobre a tempo de promover.',
  },
  {
    icon: CalendarCheck,
    title: 'Encha suas oficinas',
    description:
      'Publique workshops e datas especiais com inscrição pela própria loja, sem planilha e sem lista no caderno.',
  },
  {
    icon: MessageCircle,
    title: 'O pedido chega escrito',
    description:
      'Botão de WhatsApp com o resumo pronto. Acabou o vaivém de perguntar endereço, cartão e horário.',
  },
] as const

/** Três passos do cadastro à primeira venda. */
const STEPS = [
  {
    title: 'Crie sua loja',
    description: 'Dois minutos, sem cartão de crédito e sem instalar nada.',
  },
  {
    title: 'Monte a vitrine',
    description: 'Suba as fotos, defina preços e as regiões que você entrega.',
  },
  {
    title: 'Receba pedidos',
    description: 'Pix na sua conta e o pedido inteiro no seu WhatsApp.',
  },
] as const

const FAQ = [
  {
    q: 'Preciso saber mexer com tecnologia?',
    a: 'Não. Você cadastra os produtos como cadastraria num caderno: nome, foto, preço. O resto a plataforma resolve.',
  },
  {
    q: 'Posso usar meu próprio domínio?',
    a: `Sim, a partir do plano Essencial você aponta www.sualoja.com.br para a sua loja. No Grátis, ela fica em sualoja.${PLATFORM_DOMAIN}.`,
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
      {/*
        Espaçamento generoso em vez de divisórias de 1px: a grade de linhas
        lia como tabela, não como curadoria.
      */}
      <div className="mt-16 grid gap-x-12 gap-y-14 sm:grid-cols-2 lg:grid-cols-3">
        {FEATURES.map(({ icon: Icon, title, description }, i) => (
          <div key={title} className="group relative">
            <span
              aria-hidden
              className="absolute -top-2 right-0 font-heading text-5xl italic leading-none text-vinho/10 transition-colors duration-500 ease-editorial group-hover:text-vinho/20"
            >
              0{i + 1}
            </span>
            <span className="relative inline-flex size-10 items-center justify-center bg-vinho/8 text-vinho transition-colors duration-500 ease-editorial group-hover:bg-vinho/15">
              <Icon className="size-4" strokeWidth={1.5} />
            </span>
            <h3 className="relative mt-5 font-heading text-xl font-light text-texto">
              {title}
            </h3>
            <p className="relative mt-2 text-sm leading-[1.8] text-muted-foreground">
              {description}
            </p>
          </div>
        ))}
      </div>
    </section>
  )
}

/** Três passos, do cadastro à primeira venda. */
export function PlatformSteps() {
  return (
    <section className="bg-tinta py-24 text-creme md:py-28">
      <div className="mx-auto max-w-7xl px-6 md:px-12">
        <h2 className="text-center font-heading text-[clamp(1.75rem,4vw,2.75rem)] font-light text-creme text-balance">
          Do cadastro à primeira venda
        </h2>
        <ol className="mt-16 grid gap-12 md:grid-cols-3">
          {STEPS.map((step, i) => (
            <li key={step.title}>
              <span
                aria-hidden
                className="block h-px w-full bg-gradient-to-r from-dourado/70 to-transparent"
              />
              <p aria-hidden className="mt-8 font-heading text-5xl font-light italic text-dourado/60">
                0{i + 1}
              </p>
              <h3 className="mt-4 font-heading text-[1.375rem] font-light text-creme">
                {step.title}
              </h3>
              <p className="mt-3 text-xs leading-[1.8] text-creme/70">
                {step.description}
              </p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}

export function PlatformPlans({
  prices,
  freeMaxProducts,
  id,
}: {
  prices: Record<TenantPlan, number>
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
            prices={prices}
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
          href={`${PLATFORM_BASE}/cadastro`}
          style={{ '--fill': 'var(--vinho)' } as React.CSSProperties}
          className="btn-fill mt-10 bg-creme px-10 py-4 text-[0.6875rem] uppercase tracking-[0.15em] text-tinta transition-colors duration-500 ease-editorial hover:text-creme"
        >
          Criar minha loja
        </Link>
      </div>
    </section>
  )
}
