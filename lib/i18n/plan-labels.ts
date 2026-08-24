import { TENANT_PLANS, type TenantPlan } from '@/types/plan'

/**
 * Nome e itens de cada plano, para os cards de preço.
 *
 * As CHAVES ficam aqui e o texto no catálogo (`plans`): o card é um client
 * component, então quem resolve é o servidor que o monta — ver ADR-0010.
 */
const FEATURE_KEYS: Record<TenantPlan, readonly string[]> = {
  free: ['limits', 'orders', 'quota', 'subdomain', 'basics'],
  essential: ['limits', 'domain', 'payment', 'marketing', 'quota'],
  pro: ['inherits', 'pos', 'finance', 'crm', 'subscriptions', 'quota'],
  complete: ['inherits', 'fiscal', 'api', 'accounting', 'limits', 'quota'],
}

export interface PlanCardLabels {
  names: Record<TenantPlan, string>
  features: Record<TenantPlan, string[]>
}

/**
 * `freeMaxProducts` entra como parâmetro porque só o plano Grátis o cita, e o
 * número vem das configurações da plataforma — não do catálogo.
 */
export function planCardLabelsFrom(
  planName: (plan: string) => string,
  feature: (key: string, params: Record<string, number>) => string,
  freeMaxProducts: number,
): PlanCardLabels {
  return {
    names: Object.fromEntries(
      TENANT_PLANS.map((plan) => [plan, planName(plan)]),
    ) as Record<TenantPlan, string>,
    features: Object.fromEntries(
      TENANT_PLANS.map((plan) => [
        plan,
        FEATURE_KEYS[plan].map((key) =>
          feature(`${plan}.${key}`, { max: freeMaxProducts }),
        ),
      ]),
    ) as Record<TenantPlan, string[]>,
  }
}
