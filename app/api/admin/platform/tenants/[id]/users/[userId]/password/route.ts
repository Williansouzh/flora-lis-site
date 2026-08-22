import { tenantRepository } from '@/lib/repositories'
import { ApiError } from '@/lib/api/client'
import { readJson, withSuperAdminSession } from '@/lib/api/route-helpers'

/** Redefine a senha de um admin de loja (somente superadmin). */
export const PATCH = withSuperAdminSession<{ id: string; userId: string }>(
  async ({ request, context }) => {
  const { id, userId } = await context.params
  const { password } = (await readJson(request)) as Record<string, unknown>
  if (typeof password !== 'string' || password.length < 8 || password.length > 72) {
    throw new ApiError(422, 'VALIDATION_FAILED', 'A senha deve ter entre 8 e 72 caracteres.')
  }
  await tenantRepository.resetTenantUserPassword(id, userId, password)
  return { ok: true }
  },
)
