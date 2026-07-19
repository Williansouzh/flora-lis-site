import { productRepository, tenantRepository } from '@/lib/repositories'
import { ProductsManager } from '@/components/admin/products-manager'

export const dynamic = 'force-dynamic'

export default async function AdminProductsPage() {
  const [initial, tenant] = await Promise.all([
    productRepository.findAllForAdminPaginated({ page: 1, limit: 20 }),
    tenantRepository.me().catch(() => null),
  ])

  return (
    <ProductsManager
      initial={initial}
      maxImages={tenant?.limits.maxImagesPerProduct ?? 3}
    />
  )
}
