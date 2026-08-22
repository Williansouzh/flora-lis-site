import { tenantRepository } from '@/lib/repositories'
import { ApiError } from '@/lib/api/client'
import { readJson, withSuperAdminSession } from '@/lib/api/route-helpers'
import { deleteTenantUploads } from '@/lib/storage'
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
  if (plan === 'free' || plan === 'essential' || plan === 'pro' || plan === 'complete') patch.plan = plan
  if (typeof customDomain === 'string') patch.customDomain = customDomain
  if (Object.keys(patch).length === 0) {
    throw new ApiError(422, 'VALIDATION_FAILED', 'Nenhum campo válido.')
  }
  return tenantRepository.updateTenant(id, patch)
})

/**
 * Exclusão definitiva de uma loja (superadmin). Orquestra as duas camadas:
 *  1. cascata no banco pela API (exige loja suspensa e `?confirm=<slug>`);
 *  2. remoção dos uploads da loja no storage (S3/volume).
 *
 * A ordem importa: o storage só é limpo DEPOIS de o banco confirmar. Se a
 * limpeza do storage falhar, o banco já foi apagado — devolvemos o resultado
 * com `uploadsDeleted: false` para o operador limpar o prefixo manualmente,
 * em vez de reverter uma exclusão que já aconteceu.
 */
export const DELETE = withSuperAdminSession<{ id: string }>(
  async ({ request, context }) => {
    const { id } = await context.params
    const confirm = new URL(request.url).searchParams.get('confirm') ?? ''

    const result = await tenantRepository.purgeTenant(id, confirm)

    let uploadsDeleted = true
    try {
      await deleteTenantUploads(id)
    } catch {
      // A cascata do banco já concluiu; não reverter. O prefixo
      // `uploads/<id>/` fica para limpeza manual (ver runbook §22).
      uploadsDeleted = false
    }

    return { ...result, uploadsDeleted }
  },
)
