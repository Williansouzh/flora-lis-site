import { tenantRepository } from '@/lib/repositories'
import { withSuperAdminSession } from '@/lib/api/route-helpers'

/** Lista paginada de lojas da plataforma (somente superadmin). */
export const GET = withSuperAdminSession(({ request }) => {
  const { searchParams } = new URL(request.url)
  return tenantRepository.listTenantsPaginated(
    Number(searchParams.get('page') ?? '1'),
    Number(searchParams.get('limit') ?? '20'),
  )
})
