import { productRepository, tenantRepository } from '@/lib/repositories'
import { fiscalRepository } from '@/lib/repositories/fiscal.repository.api'
import { ProductsManager } from '@/components/admin/products-manager'
import { productCategoryAliases } from '@/lib/i18n/server-labels'

export const dynamic = 'force-dynamic'

export default async function AdminProductsPage() {
  const [initial, tenant, categoryAliases, fiscal] = await Promise.all([
    productRepository.findAllForAdminPaginated({ page: 1, limit: 20 }),
    tenantRepository.me().catch(() => null),
    productCategoryAliases(),
    fiscalRepository.get().catch(() => null),
  ])

  return (
    <ProductsManager
      initial={initial}
      maxImages={tenant?.limits.maxImagesPerProduct ?? 3}
      categoryAliases={categoryAliases}
      showFiscal={Boolean(fiscal?.allowed && fiscal.profile?.enabled)}
      showShipping={tenant?.limits.allowShipping === true}
    />
  )
}
