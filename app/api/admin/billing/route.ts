import { tenantRepository } from '@/lib/repositories'
import { withAdminSession } from '@/lib/api/route-helpers'
import type { TenantPlan } from '@/lib/repositories/tenant.repository.api'

/** Situação do plano da loja (painel "Plano"). */
export const GET = withAdminSession(() => tenantRepository.billingStatus())

/** Inicia o upgrade para o plano Profissional (retorna URL do checkout MP). */
export const POST = withAdminSession(async ({ request }) => {
  const body = (await request.json()) as { plan?: TenantPlan }
  if (!body.plan || body.plan === 'free') {
    return Response.json({ error: 'Selecione um plano pago.' }, { status: 400 })
  }
  return tenantRepository.upgrade(body.plan)
})
