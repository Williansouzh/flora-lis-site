import type { ReactNode } from 'react'
import { SIGNUP_KEYS, type SignupLabels } from './signup-labels'

const PLANS = ['free', 'essential', 'pro', 'complete'] as const

/**
 * Monta os textos do cadastro a partir de tradutores.
 *
 * Recebe os tradutores separados porque as fontes são três: o texto do
 * formulário (`platform.signup`), a marcação da frase de ativação, e o NOME de
 * cada plano, que vive em `plans` e é o mesmo exibido no painel e na fatura.
 *
 * Tudo sai daqui RESOLVIDO — nenhuma função no objeto. Ele atravessa a
 * fronteira server→client, e o React não serializa função: a página respondia
 * 500 em produção enquanto typecheck, lint e testes ficavam verdes.
 */
export function signupLabelsFrom(
  t: (key: string, params?: Record<string, string | number>) => string,
  rich: (key: string) => ReactNode,
  planName: (plan: string) => string,
  /*
   * O preço formatado de cada plano pago e o teto do Grátis. Vêm de quem
   * chama porque saem das configurações da plataforma, não do catálogo.
   */
  pricing: { freeMaxProducts: number; paid: Record<string, string> },
): SignupLabels {
  return {
    ...(Object.fromEntries(SIGNUP_KEYS.map((k) => [k, t(k)])) as Record<
      (typeof SIGNUP_KEYS)[number],
      string
    >),
    activateHint: rich('activateHint'),
    planNames: Object.fromEntries(PLANS.map((plan) => [plan, planName(plan)])),
    planHints: Object.fromEntries(
      PLANS.map((plan) => [
        plan,
        plan === 'free'
          ? t('freeHint', { max: pricing.freeMaxProducts })
          : t('paidHint', { price: pricing.paid[plan] ?? '' }),
      ]),
    ),
  }
}
