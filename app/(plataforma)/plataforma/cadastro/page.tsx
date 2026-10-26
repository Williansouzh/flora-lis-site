import type { Metadata } from 'next'
import { headers } from 'next/headers'
import { formatCurrency } from '@/lib/utils/format'
import { signupLabelsFrom } from '@/lib/i18n/signup-labels-resolve'
import { getTranslations } from 'next-intl/server'
import { serverLabels } from '@/lib/i18n/server-labels'
import { STORE_PERSONALITIES } from '@/types/store-personality'
import { tenantRepository } from '@/lib/repositories'
import { PLATFORM_DOMAIN } from '@/lib/platform-host'
import { StoreSignupForm } from '@/components/site/store-signup-form'
import { TENANT_PLANS } from '@/types/plan'
import { PlatformFaq } from '@/components/platform/platform-sections'

export const metadata: Metadata = {
  title: 'Crie sua floricultura online',
  description:
    'Monte a loja virtual da sua floricultura em minutos: catálogo, pedidos com Pix, entregas por CEP e painel completo. Grátis para começar.',
}

export const dynamic = 'force-dynamic'

/**
 * Página de conversão: hero curto e o formulário. As features e a tabela de
 * planos ficam na home e em /precos — repeti-las aqui só afastaria o
 * formulário de quem já decidiu criar a loja.
 */
export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{ plano?: string | string[] }>
}) {
  // Os planos da home e de /precos linkam `/cadastro?plano=pro`.
  const { plano } = await searchParams
  const initialPlan = TENANT_PLANS.find((plan) => plan === plano)
  const requestHeaders = await headers()
  const requestHost =
    requestHeaders.get('x-forwarded-host') ?? requestHeaders.get('host') ?? ''
  const tp = await getTranslations('platform.pages')
  const [ts, tPlans] = await Promise.all([
    getTranslations('platform.signup'),
    getTranslations('plans'),
  ])
  const [plans, personalityLabels] = await Promise.all([
    tenantRepository.publicPlans().catch(() => null),
    serverLabels('theme.storePersonality', STORE_PERSONALITIES),
  ])
  const prices = plans?.prices ?? {
    free: 0,
    essential: 7900,
    pro: 14900,
    complete: 24900,
  }
  const freeMaxProducts = plans?.plans.free.maxProducts ?? 25
  const signupLabels = signupLabelsFrom(
    ts,
    (key) => ts.rich(key, { b: (chunks) => <strong>{chunks}</strong> }),
    (plan) => tPlans(plan),
    {
      freeMaxProducts,
      paid: {
        essential: formatCurrency(prices.essential),
        pro: formatCurrency(prices.pro),
        complete: formatCurrency(prices.complete),
      },
    },
  )

  return (
    <div className="flex flex-col">
      <section className="mx-auto grid w-full max-w-5xl gap-12 px-6 py-20 md:grid-cols-2 md:px-12 md:py-24">
        <div className="flex flex-col justify-center gap-5">
          <span className="text-[0.6875rem] font-bold uppercase tracking-[0.16em]">{tp('signUp')}</span>
          <h1 className="font-heading text-[clamp(2rem,4.5vw,3rem)] leading-tight text-texto text-balance">
            Sua loja no ar em dois minutos
          </h1>
          <p className="max-w-md text-sm leading-[1.8] text-muted-foreground">
            Depois é só personalizar as cores, cadastrar os produtos e começar a
            receber pedidos.
          </p>
          <ol className="mt-2 flex flex-col gap-3 text-sm text-muted-foreground">
            {[
              'Escolha o plano e o endereço da loja',
              'Personalize cores, logo e entregas no painel',
              'Compartilhe o link e receba pedidos',
            ].map((step, i) => (
              <li key={step} className="flex gap-4">
                <span className="font-heading text-lg text-vinho">
                  0{i + 1}
                </span>
                {step}
              </li>
            ))}
          </ol>
        </div>

        <StoreSignupForm
          platformDomain={PLATFORM_DOMAIN}
          requestHost={requestHost}
          personalityLabels={personalityLabels}
          labels={signupLabels}
          initialPlan={initialPlan}
        />
      </section>

      <PlatformFaq />
    </div>
  )
}
