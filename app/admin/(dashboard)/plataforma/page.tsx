import { redirect } from 'next/navigation'
import { headers } from 'next/headers'
import { showcaseRepository, tenantRepository } from '@/lib/repositories'
import { requireSuperAdminSession } from '@/lib/services/auth.service'
import { PlatformManager } from '@/components/admin/platform-manager'
import { ShowcaseManager } from '@/components/admin/showcase-manager'
import type { PaginatedPlatformTenants } from '@/lib/repositories/tenant.repository.api'

export const dynamic = 'force-dynamic'

const PLATFORM_DOMAIN = process.env.PLATFORM_DOMAIN ?? 'viveiro.app.br'
const EMPTY_RESULT: PaginatedPlatformTenants = {
  tenants: [],
  total: 0,
  page: 1,
  limit: 20,
  pages: 0,
  summary: {
    tenants: 0,
    proTenants: 0,
    orders: 0,
    ordersThisMonth: 0,
    trials: 0,
    pastDue: 0,
    newLast30d: 0,
    mrrCents: 0,
  },
}

export default async function AdminPlatformPage() {
  const session = await requireSuperAdminSession()
  if (!session) redirect('/admin/dashboard')
  const requestHeaders = await headers()
  const requestHost =
    requestHeaders.get('x-forwarded-host') ?? requestHeaders.get('host') ?? ''

  const [tenants, showcase] = await Promise.all([
    tenantRepository.listTenantsPaginated(1, 20).catch(() => EMPTY_RESULT),
    showcaseRepository.listAll().catch(() => []),
  ])
  return (
    <div className="space-y-12">
      <PlatformManager
        initial={tenants}
        platformDomain={PLATFORM_DOMAIN}
        requestHost={requestHost}
      />
      <ShowcaseManager initial={showcase} />
    </div>
  )
}
