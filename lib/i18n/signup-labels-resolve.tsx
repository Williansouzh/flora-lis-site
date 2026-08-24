import type { ReactNode } from 'react'
import { SIGNUP_KEYS, type SignupLabels } from './signup-labels'

/**
 * Monta os textos do cadastro a partir de tradutores.
 *
 * Recebe os três tradutores separados porque as fontes são três: o texto do
 * formulário (`platform.signup`), a marcação da frase de ativação, e o NOME de
 * cada plano, que vive em `plans` e é o mesmo exibido no painel e na fatura.
 */
export function signupLabelsFrom(
  t: (key: string, params?: Record<string, string | number>) => string,
  rich: (key: string) => ReactNode,
  planName: (plan: string) => string,
): SignupLabels {
  return {
    ...(Object.fromEntries(SIGNUP_KEYS.map((k) => [k, t(k)])) as Record<
      (typeof SIGNUP_KEYS)[number],
      string
    >),
    freeHint: (max: number) => t('freeHint', { max }),
    paidHint: (price: string) => t('paidHint', { price }),
    activateHint: rich('activateHint'),
    planNames: Object.fromEntries(
      ['free', 'essential', 'pro', 'complete'].map((p) => [p, planName(p)]),
    ),
  }
}
