import { tenantRepository } from '@/lib/repositories'
import { withSuperAdminSession } from '@/lib/api/route-helpers'

/** Lista todas as lojas da plataforma (somente superadmin). */
export const GET = withSuperAdminSession(async () => ({
  tenants: await tenantRepository.listAllTenants(),
}))
