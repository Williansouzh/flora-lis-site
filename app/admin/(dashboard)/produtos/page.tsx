import { productRepository, tenantRepository } from '@/lib/repositories'
import { ProductsManager } from '@/components/admin/products-manager'
import { productCategoryAliases } from '@/lib/i18n/server-labels'

export const dynamic = 'force-dynamic'

export default async function AdminProductsPage() {
  const [initial, tenant, categoryAliases] = await Promise.all([
    productRepository.findAllForAdminPaginated({ page: 1, limit: 20 }),
    tenantRepository.me().catch(() => null),
    productCategoryAliases(),
  ])

  return (
    <ProductsManager
      initial={initial}
      maxImages={tenant?.limits.maxImagesPerProduct ?? 3}
      categoryAliases={categoryAliases}
    />
  )
}
