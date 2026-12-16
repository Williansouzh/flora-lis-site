import Image from 'next/image'
import Link from 'next/link'
import { planCardLabelsFrom } from '@/lib/i18n/plan-labels'
import { useTranslations } from 'next-intl'
import { ArrowUpRight } from 'lucide-react'
import { PLATFORM_BASE, PLATFORM_DOMAIN } from '@/lib/platform-host'
import { formatCurrency } from '@/lib/utils/format'
import { TENANT_PLANS, type TenantPlan } from '@/types/plan'
import romanceEterno from '@/public/images/products/romance-eterno.png'

/*
 * Blocos do site de vendas, extraídos para que a home, a página de preços e a
 * de cadastro compartilhem o MESMO conteúdo. Duplicar as features em duas
 * páginas garante que uma delas fique desatualizada.
 *
 * Visual do redesign "Caderno de ateliê": listas numeradas com filete em vez
 * de cards e ícones, raio de 4px, nenhuma sombra nos blocos editoriais. As
 * cores e fontes vêm do escopo `.platform-shell` (globals.css).
 */

/*
 * Cada item responde "e daí?" — o benefício para a floricultura, não a
 * funcionalidade. "Código copia e cola em todo pedido" descreve o software;
 * "seu cliente paga em segundos e o dinheiro cai na SUA conta" descreve o que
 * muda na vida de quem vende flor.
 */
const FEATURES = [
  'whiteLabel',
  'payment',
  'delivery',
  'stock',
  'events',
  'whatsapp',
] as const

/** Três passos do cadastro à primeira venda. */
const STEPS = ['create', 'setup', 'sell'] as const

const FAQ = ['tech', 'domain', 'money', 'cancel'] as const

const eyebrow = 'text-micro font-bold uppercase tracking-caps'
const sectionTitle = 'font-heading text-[clamp(2rem,3.1vw,2.75rem)]'
const wrap = 'mx-auto w-full max-w-7xl px-5 md:px-12'

/** Botão principal da plataforma: sólido na cor da marca, raio de 4px. */
export const platformButton =
  'inline-flex min-h-12 items-center justify-center gap-4 rounded-[var(--radius)] border border-vinho bg-vinho px-6 py-3 font-semibold leading-snug text-primary-foreground transition-[filter] hover:brightness-90'

export function PlatformFeatures() {
  const t = useTranslations('platform.features')
  return (
    <section className="bg-secondary py-14 md:py-[5.3rem]">
      <div
        className={`${wrap} grid gap-7 md:grid-cols-[0.8fr_1.2fr] md:gap-20`}
      >
        <div className="md:sticky md:top-32 md:self-start">
          <p className={eyebrow}>{t('eyebrow')}</p>
          <h2 className={`${sectionTitle} mt-[1.125rem] md:mb-7`}>
            {t('title')}
          </h2>
          <Image
            src={romanceEterno}
            alt="Buquê de rosas vermelhas embrulhado em papel kraft com laço"
            sizes="(min-width: 768px) 32vw, 0px"
            className="hidden aspect-[1.2] w-full object-cover md:block"
          />
        </div>
        <ol className="border-b border-border">
          {FEATURES.map((key, i) => (
            <li
              key={key}
              className="grid grid-cols-[2rem_1fr] gap-3 border-t border-border py-6 md:gap-5 md:py-[1.625rem]"
            >
              <span
                aria-hidden
                className="pt-1 font-heading text-[1.0625rem] text-vinho"
              >
                {String(i + 1).padStart(2, '0')}
              </span>
              <div>
                <h3 className="mb-2.5 font-heading text-2xl md:text-[1.5625rem]">
                  {t(`${key}.title`)}
                </h3>
                <p className="max-w-[33rem] text-[0.9375rem]">
                  {t(`${key}.description`)}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}

/** Três passos, do cadastro à primeira venda. */
export function PlatformSteps() {
  const t = useTranslations('platform.steps')
  return (
    <section className="bg-vinho py-14 text-primary-foreground md:py-[5.3rem]">
      <div className={wrap}>
        <p className={`${eyebrow} mb-[1.125rem]`}>{t('eyebrow')}</p>
        <h2 className={`${sectionTitle} max-w-xl`}>{t('title')}</h2>
        <ol className="mt-8 grid gap-6 md:mt-11 md:grid-cols-3 md:gap-12">
          {STEPS.map((key, i) => (
            <li
              key={key}
              className="grid grid-cols-[2.25rem_1fr] gap-x-4 border-t border-primary-foreground/40 pt-6 md:block"
            >
              <span
                aria-hidden
                className="row-span-2 font-heading text-2xl text-rosa md:text-3xl"
              >
                {String(i + 1).padStart(2, '0')}
              </span>
              <h3 className="mb-2.5 font-heading text-2xl md:mt-5 md:mb-3 md:text-[1.75rem]">
                {t(`${key}.title`)}
              </h3>
              <p className="text-[0.9375rem]">{t(`${key}.description`)}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}

/**
 * Planos em linhas, não em cards: comparar quatro colunas de itens soltos era
 * mais difícil do que ler linha a linha. Nenhum plano leva selo de "mais
 * escolhido" — não há dado que sustente o ranking.
 *
 * Cada botão leva ao cadastro com o plano na URL (`/cadastro?plano=pro`). Antes
 * os cards disparavam um evento que só o formulário de /cadastro escutava, e
 * ele não existe nesta página nem em /precos: o clique não fazia nada.
 */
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
  const labels = planCardLabelsFrom(
    (plan) => tPlans(plan),
    (key, params) => tFeature(key, params),
    freeMaxProducts,
  )
  return (
    <section id={id} className={`${wrap} scroll-mt-28 py-14 md:py-[5.3rem]`}>
      <div className="mb-10 max-w-[38rem]">
        <p className={eyebrow}>{t('eyebrow')}</p>
        <h2 className={`${sectionTitle} mt-[1.125rem] max-w-[16rem] md:max-w-[19rem]`}>
          {t('title')}
        </h2>
        <p className="mt-[1.125rem]">{t('subtitle')}</p>
      </div>
      <div className="border-b border-border">
        {TENANT_PLANS.map((plan) => {
          const name = labels.names[plan]
          return (
            <article
              key={plan}
              className="grid grid-cols-[minmax(0,1fr)] gap-[1.125rem] border-t border-border py-[1.625rem] md:grid-cols-[10.3rem_1fr] md:gap-[1.875rem] md:py-[1.875rem] lg:grid-cols-[13rem_1fr_12.8rem] lg:items-start"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 md:block">
                <h3 className="font-heading text-[1.625rem] md:mb-2 md:text-[1.6875rem]">
                  {name}
                </h3>
                <p className="whitespace-nowrap font-heading text-[1.6875rem]">
                  {formatCurrency(plan === 'free' ? 0 : prices[plan])}
                  <small className="font-sans text-xs">
                    {t('perMonth')}
                  </small>
                </p>
              </div>
              <ul className="grid gap-x-[1.625rem] gap-y-2 text-[0.8125rem] sm:grid-cols-2">
                {labels.features[plan].map((feature) => (
                  <li key={feature}>
                    <span aria-hidden className="text-vinho">
                      —{' '}
                    </span>
                    {feature}
                  </li>
                ))}
              </ul>
              <Link
                href={`${PLATFORM_BASE}/cadastro?plano=${plan}`}
                className="inline-flex min-h-12 items-center justify-center whitespace-nowrap rounded-[var(--radius)] border border-vinho px-4 font-semibold text-vinho transition-colors hover:bg-vinho hover:text-primary-foreground md:col-start-2 md:justify-self-start lg:col-start-auto lg:justify-self-stretch"
              >
                {plan === 'free'
                  ? t('startFree')
                  : t('choose', { plan: name })}
              </Link>
            </article>
          )
        })}
      </div>
    </section>
  )
}

/**
 * Respostas abertas: são quatro e curtas, e recolhê-las escondia exatamente o
 * argumento ("o Pix cai na SUA conta") que a pergunta deveria entregar.
 */
export function PlatformFaq() {
  const t = useTranslations('platform.faq')
  return (
    <section className="bg-secondary py-14 md:py-[5.3rem]">
      <div
        className={`${wrap} grid gap-7 md:grid-cols-[0.8fr_1.2fr] md:gap-20`}
      >
        <div>
          <p className={`${eyebrow} mb-[1.125rem]`}>{t('eyebrow')}</p>
          <h2 className={sectionTitle}>{t('title')}</h2>
        </div>
        <div className="border-b border-border">
          {FAQ.map((key) => (
            <article key={key} className="border-t border-border py-6">
              <h3 className="mb-3 font-sans text-lg font-semibold tracking-normal">
                {t(`${key}.q`)}
              </h3>
              <p className="text-[0.9375rem]">
                {t(`${key}.a`, { domain: PLATFORM_DOMAIN })}
              </p>
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}

/** Chamada final: clara, título à esquerda e ação à direita. */
export function PlatformCta() {
  const t = useTranslations('platform.cta')
  return (
    <section
      className={`${wrap} border-b border-border py-14 md:flex md:items-center md:justify-between md:gap-10 md:py-[5.3rem]`}
    >
      <div>
        <h2 className={`${sectionTitle} max-w-[17rem] md:max-w-[19rem]`}>
          {t.rich('title', { em: (chunks) => chunks })}
        </h2>
        <p className="mt-5">{t('subtitle')}</p>
      </div>
      <Link
        href={`${PLATFORM_BASE}/cadastro`}
        className={`${platformButton} mt-6 shrink-0 md:mt-0`}
      >
        {t('action')}
        <ArrowUpRight aria-hidden className="size-4" />
      </Link>
    </section>
  )
}
