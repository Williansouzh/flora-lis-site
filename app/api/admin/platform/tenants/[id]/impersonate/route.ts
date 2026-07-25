import { tenantRepository } from '@/lib/repositories'
import { withSuperAdminSession } from '@/lib/api/route-helpers'

/** Superadmin obtém o token de suporte para entrar como a loja. */
export const POST = withSuperAdminSession<{ id: string }>(
  async ({ context }) => {
    const { id } = await context.params
    return tenantRepository.impersonate(id)
  },
)
