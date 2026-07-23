import { redirect } from 'next/navigation'
import { tenantRepository } from '@/lib/repositories'
import { requireSuperAdminSession } from '@/lib/services/auth.service'
import { PlatformManager } from '@/components/admin/platform-manager'
import type { PaginatedPlatformTenants } from '@/lib/repositories/tenant.repository.api'

export const dynamic = 'force-dynamic'

const PLATFORM_DOMAIN = process.env.PLATFORM_DOMAIN ?? 'floraelis.com.br'
const EMPTY_RESULT: PaginatedPlatformTenants = {
  tenants: [],
  total: 0,
  page: 1,
  limit: 20,
  pages: 0,
  summary: { tenants: 0, proTenants: 0, orders: 0 },
}

export default async function AdminPlatformPage() {
  const session = await requireSuperAdminSession()
  if (!session) redirect('/admin/dashboard')

  const tenants = await tenantRepository
    .listTenantsPaginated(1, 20)
    .catch(() => EMPTY_RESULT)
  return <PlatformManager initial={tenants} platformDomain={PLATFORM_DOMAIN} />
}
