import type { Metadata } from 'next'
import {
  CalendarCheck,
  CreditCard,
  MessageCircle,
  Palette,
  PackageCheck,
  Truck,
} from 'lucide-react'
import { tenantRepository } from '@/lib/repositories'
import { StoreSignupForm } from '@/components/site/store-signup-form'
import { PricingCards } from '@/components/site/pricing-cards'

export const metadata: Metadata = {
  title: 'Crie sua floricultura online',
  description:
    'Monte a loja virtual da sua floricultura em minutos: catálogo, pedidos com Pix, entregas por CEP e painel completo. Grátis para começar.',
}

export const dynamic = 'force-dynamic'

const PLATFORM_DOMAIN = process.env.PLATFORM_DOMAIN ?? 'floraelis.com.br'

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
      'Defina zonas de entrega com taxas por bairro ou região, além de pontos de retirada.',
  },
  {
    icon: PackageCheck,
    title: 'Estoque de flor de verdade',
    description:
      'Controle por lotes com validade (FEFO) e alertas de vencimento — flores murcham, seu estoque sabe disso.',
  },
  {
    icon: MessageCircle,
    title: 'Cartão de mensagem',
    description:
      'O cliente escreve a dedicatória no checkout e ela chega junto com as flores.',
  },
  {
    icon: CalendarCheck,
    title: 'Data e horário de entrega',
    description:
      'Cliente escolhe o dia e a janela (manhã, tarde, noite), com hora de corte configurável.',
  },
] as const

const FAQ = [
  {
    q: 'Preciso de cartão de crédito para começar?',
    a: 'Não. O plano Grátis não pede cartão e não tem prazo — você só assina o Profissional se e quando quiser.',
  },
  {
    q: 'Como recebo o dinheiro das vendas?',
    a: 'Direto na sua conta: no plano Grátis, o cliente paga pelo Pix da sua chave e você confirma o pedido; no Profissional, o Mercado Pago da SUA conta recebe e confirma automaticamente.',
  },
  {
    q: 'Posso usar meu próprio domínio?',
    a: 'Sim, no plano Profissional você aponta www.sualoja.com.br para a sua loja. No Grátis, sua loja fica em sualoja.' + PLATFORM_DOMAIN + '.',
  },
  {
    q: 'Consigo migrar do plano Grátis para o Profissional depois?',
    a: 'Sim, a qualquer momento, pela página "Plano" do painel. Seus produtos e pedidos continuam exatamente onde estão.',
  },
] as const

export default async function SignupPage() {
  const plans = await tenantRepository.publicPlans().catch(() => null)
  const proPlanPrice = plans?.proPlanPrice ?? 9900
  const freeMaxProducts = plans?.plans.free.maxProducts ?? 25

  return (
    <div className="flex flex-col">
      {/* ─── Hero ─── */}
      <section className="bg-secondary">
        <div className="mx-auto flex max-w-6xl flex-col items-center gap-6 px-4 py-16 text-center md:py-24">
          <span className="text-xs font-medium uppercase tracking-[0.2em] text-primary">
            Para floriculturas
          </span>
          <h1 className="max-w-3xl font-serif text-4xl leading-tight text-foreground text-balance md:text-6xl">
            Sua floricultura online em minutos, com a sua cara
          </h1>
          <p className="max-w-xl text-pretty leading-relaxed text-muted-foreground">
            Catálogo com fotos, pedidos com Pix, cartão de mensagem, zonas de
            entrega e controle de estoque com validade — tudo em um painel
            simples, feito para quem vende flores.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <a
              href="#criar-loja"
              className="inline-flex h-12 items-center justify-center rounded-full bg-vinho px-8 text-sm font-medium text-primary-foreground transition-colors hover:bg-vinho-escuro"
            >
              Criar minha loja grátis
            </a>
            <a
              href="#planos"
              className="inline-flex h-12 items-center justify-center rounded-full border border-vinho px-8 text-sm font-medium text-vinho transition-colors hover:bg-rosa-suave"
            >
              Ver planos
            </a>
          </div>
          <p className="text-xs text-texto-suave">
            Grátis para começar · sem cartão de crédito · loja no ar hoje
          </p>
        </div>
      </section>

      {/* ─── Funcionalidades ─── */}
      <section className="mx-auto max-w-6xl px-4 py-16 md:py-20">
        <h2 className="text-center font-serif text-3xl text-foreground md:text-4xl">
          Tudo o que uma floricultura precisa para vender online
        </h2>
        <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(({ icon: Icon, title, description }) => (
            <div
              key={title}
              className="rounded-xl border border-border bg-card p-6"
            >
              <Icon className="size-6 text-dourado" />
              <h3 className="mt-3 font-heading text-lg text-foreground">{title}</h3>
              <p className="mt-1 text-sm leading-relaxed text-texto-suave">
                {description}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* ─── Planos ─── */}
      <section id="planos" className="scroll-mt-24 bg-creme-escuro/50 py-16 md:py-20">
        <div className="mx-auto max-w-6xl px-4">
          <h2 className="text-center font-serif text-3xl text-foreground md:text-4xl">
            Planos simples, sem surpresa
          </h2>
          <p className="mx-auto mt-2 max-w-md text-center text-sm text-texto-suave">
            Comece grátis e faça upgrade quando a loja crescer.
          </p>
          <div className="mt-10">
            <PricingCards
              proPlanPrice={proPlanPrice}
              freeMaxProducts={freeMaxProducts}
            />
          </div>
        </div>
      </section>

      {/* ─── Cadastro ─── */}
      <section id="criar-loja" className="scroll-mt-24 mx-auto grid w-full max-w-5xl gap-10 px-4 py-16 md:grid-cols-2 md:py-20">
        <div className="flex flex-col justify-center gap-4">
          <h2 className="font-serif text-3xl leading-tight text-foreground md:text-4xl">
            Crie sua loja agora
          </h2>
          <p className="max-w-md leading-relaxed text-muted-foreground">
            Em menos de dois minutos sua floricultura está no ar. Depois é só
            personalizar as cores, cadastrar os produtos e começar a vender.
          </p>
          <ul className="space-y-2 text-sm text-texto-suave">
            <li>1. Escolha o plano e o endereço da loja</li>
            <li>2. Personalize cores, logo e entregas no painel</li>
            <li>3. Compartilhe o link e receba pedidos</li>
          </ul>
        </div>
        <StoreSignupForm
          platformDomain={PLATFORM_DOMAIN}
          proPlanPrice={proPlanPrice}
          freeMaxProducts={freeMaxProducts}
        />
      </section>

      {/* ─── FAQ ─── */}
      <section className="mx-auto w-full max-w-3xl px-4 pb-20">
        <h2 className="text-center font-serif text-3xl text-foreground">
          Perguntas frequentes
        </h2>
        <div className="mt-8 space-y-4">
          {FAQ.map(({ q, a }) => (
            <details
              key={q}
              className="group rounded-xl border border-border bg-card p-5"
            >
              <summary className="cursor-pointer list-none font-medium text-foreground">
                {q}
              </summary>
              <p className="mt-2 text-sm leading-relaxed text-texto-suave">{a}</p>
            </details>
          ))}
        </div>
      </section>
    </div>
  )
}
