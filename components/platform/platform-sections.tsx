import Link from 'next/link'
import { planCardLabelsFrom } from '@/lib/i18n/plan-labels'
import { useTranslations } from 'next-intl'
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
/* Só o ícone fica aqui — título e descrição vêm do catálogo. */
const FEATURES = [
  { key: 'whiteLabel', icon: Palette },
  { key: 'payment', icon: CreditCard },
  { key: 'delivery', icon: Truck },
  { key: 'stock', icon: PackageCheck },
  { key: 'events', icon: CalendarCheck },
  { key: 'whatsapp', icon: MessageCircle },
] as const

/** Três passos do cadastro à primeira venda. */
const STEPS = ['create', 'setup', 'sell'] as const

const FAQ = ['tech', 'domain', 'money', 'cancel'] as const

export function PlatformFeatures() {
  const t = useTranslations('platform.features')
  return (
    <section className="mx-auto max-w-7xl px-6 py-24 md:px-12 md:py-28">
      <h2 className="text-center font-heading text-[clamp(1.75rem,4vw,2.75rem)] font-light text-texto text-balance">
        {t('title')}
      </h2>
      {/*
        Espaçamento generoso em vez de divisórias de 1px: a grade de linhas
        lia como tabela, não como curadoria.
      */}
      <div className="mt-16 grid gap-x-12 gap-y-14 sm:grid-cols-2 lg:grid-cols-3">
        {FEATURES.map(({ icon: Icon, key }, i) => (
          <div key={key} className="group relative">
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
              {t(`${key}.title`)}
            </h3>
            <p className="relative mt-2 text-sm leading-[1.8] text-muted-foreground">
              {t(`${key}.description`)}
            </p>
          </div>
        ))}
      </div>
    </section>
  )
}

/** Três passos, do cadastro à primeira venda. */
export function PlatformSteps() {
  const t = useTranslations('platform.steps')
  return (
    <section className="bg-tinta py-24 text-creme md:py-28">
      <div className="mx-auto max-w-7xl px-6 md:px-12">
        <h2 className="text-center font-heading text-[clamp(1.75rem,4vw,2.75rem)] font-light text-creme text-balance">
          {t('title')}
        </h2>
        <ol className="mt-16 grid gap-12 md:grid-cols-3">
          {STEPS.map((key, i) => (
            <li key={key}>
              <span
                aria-hidden
                className="block h-px w-full bg-gradient-to-r from-dourado/70 to-transparent"
              />
              <p
                aria-hidden
                className="mt-8 font-heading text-5xl font-light italic text-dourado/60"
              >
                0{i + 1}
              </p>
              <h3 className="mt-4 font-heading text-[1.375rem] font-light text-creme">
                {t(`${key}.title`)}
              </h3>
              <p className="mt-3 text-xs leading-[1.8] text-creme/70">
                {t(`${key}.description`)}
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
  const t = useTranslations('platform.plans')
  const tPlans = useTranslations('plans')
  const tFeature = useTranslations('plans.features')
  const planLabels = planCardLabelsFrom(
    (plan) => tPlans(plan),
    (key, params) => tFeature(key, params),
    freeMaxProducts,
  )
  return (
    <section id={id} className="scroll-mt-24 bg-creme-escuro py-24 md:py-28">
      <div className="mx-auto max-w-7xl px-6 md:px-12">
        <h2 className="text-center font-heading text-[clamp(1.75rem,4vw,2.75rem)] font-light text-texto text-balance">
          {t('title')}
        </h2>
        <p className="mx-auto mt-3 max-w-md text-center text-sm leading-[1.8] text-muted-foreground">
          {t('subtitle')}
        </p>
        <div className="mt-12">
          <PricingCards prices={prices} labels={planLabels} />
        </div>
      </div>
    </section>
  )
}

export function PlatformFaq() {
  const t = useTranslations('platform.faq')
  return (
    <section className="mx-auto w-full max-w-3xl px-6 py-24 md:px-12">
      <h2 className="text-center font-heading text-[clamp(1.75rem,4vw,2.75rem)] font-light text-texto">
        {t('title')}
      </h2>
      <div className="mt-10 flex flex-col gap-px bg-border">
        {FAQ.map((key) => (
          <details key={key} className="group bg-background p-6">
            <summary className="cursor-pointer list-none text-sm font-medium text-texto">
              {t(`${key}.q`)}
            </summary>
            <p className="mt-3 text-sm leading-[1.8] text-muted-foreground">
              {t(`${key}.a`, { domain: PLATFORM_DOMAIN })}
            </p>
          </details>
        ))}
      </div>
    </section>
  )
}

/** Chamada final com fundo escuro, no mesmo padrão da vitrine. */
export function PlatformCta() {
  const t = useTranslations('platform.cta')
  return (
    <section className="relative overflow-hidden bg-tinta py-24 md:py-28">
      <span
        aria-hidden
        className="pointer-events-none absolute left-1/2 top-1/2 h-[32rem] w-[32rem] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,var(--vinho)_0%,transparent_70%)] opacity-25"
      />
      <div className="relative mx-auto flex max-w-2xl flex-col items-center px-6 text-center md:px-12">
        <h2 className="font-heading text-[clamp(1.75rem,4.5vw,3rem)] font-light text-creme text-balance">
          {t.rich('title', {
            em: (chunks) => (
              <em className="italic text-dourado-claro">{chunks}</em>
            ),
          })}
        </h2>
        <p className="mt-6 max-w-md text-sm leading-[1.8] text-creme/70">
          {t('subtitle')}
        </p>
        <Link
          href={`${PLATFORM_BASE}/cadastro`}
          style={{ '--fill': 'var(--vinho)' } as React.CSSProperties}
          className="btn-fill mt-10 bg-creme px-10 py-4 text-[0.6875rem] uppercase tracking-[0.15em] text-tinta transition-colors duration-500 ease-editorial hover:text-creme"
        >
          {t('action')}
        </Link>
      </div>
    </section>
  )
}
