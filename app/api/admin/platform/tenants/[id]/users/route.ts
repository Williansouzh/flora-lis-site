import { tenantRepository } from '@/lib/repositories'
import { withSuperAdminSession } from '@/lib/api/route-helpers'

/** Admins de uma loja (somente superadmin). */
export const GET = withSuperAdminSession<{ id: string }>(async ({ context }) => {
  const { id } = await context.params
  return { users: await tenantRepository.listTenantUsers(id) }
})
