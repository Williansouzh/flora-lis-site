/**
 * Planos do SaaS.
 *
 * Vive em `types/` — e não junto do repositório — porque é valor de RUNTIME
 * consumido por client components (o seletor de plano na tela da plataforma).
 * `lib/repositories/tenant.repository.api.ts` é `server-only`: importar o tipo
 * de lá funcionava por ser apagado na compilação, mas importar a lista não.
 *
 * `pro` continua significando Profissional para preservar as lojas criadas
 * antes da grade de preços atual.
 */
export const TENANT_PLANS = ['free', 'essential', 'pro', 'complete'] as const
export type TenantPlan = (typeof TENANT_PLANS)[number]
