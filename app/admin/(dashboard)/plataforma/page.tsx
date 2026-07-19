import { redirect } from 'next/navigation'
import { tenantRepository } from '@/lib/repositories'
import { requireSuperAdminSession } from '@/lib/services/auth.service'
import { PlatformManager } from '@/components/admin/platform-manager'

export const dynamic = 'force-dynamic'

const PLATFORM_DOMAIN = process.env.PLATFORM_DOMAIN ?? 'floraelis.com.br'

export default async function AdminPlatformPage() {
  const session = await requireSuperAdminSession()
  if (!session) redirect('/admin/dashboard')

  const tenants = await tenantRepository.listAllTenants().catch(() => [])
  return <PlatformManager initial={tenants} platformDomain={PLATFORM_DOMAIN} />
}
