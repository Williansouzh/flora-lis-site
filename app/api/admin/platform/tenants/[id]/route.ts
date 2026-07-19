import { tenantRepository } from '@/lib/repositories'
import { ApiError } from '@/lib/api/client'
import { readJson, withSuperAdminSession } from '@/lib/api/route-helpers'
import type { PlatformTenantPatch } from '@/lib/repositories/tenant.repository.api'

/** Atualiza uma loja: nome, status, plano, domínio (somente superadmin). */
export const PATCH = withSuperAdminSession<{ id: string }>(async ({ request, context }) => {
  const { id } = await context.params
  const { name, status, plan, customDomain } = (await readJson(
    request,
  )) as Record<string, unknown>

  const patch: PlatformTenantPatch = {}
  if (typeof name === 'string') patch.name = name
  if (status === 'active' || status === 'suspended') patch.status = status
  if (plan === 'free' || plan === 'pro') patch.plan = plan
  if (typeof customDomain === 'string') patch.customDomain = customDomain
  if (Object.keys(patch).length === 0) {
    throw new ApiError(422, 'Nenhum campo válido.')
  }
  return tenantRepository.updateTenant(id, patch)
})
