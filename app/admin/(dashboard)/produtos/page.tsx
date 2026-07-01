import { productRepository } from '@/lib/repositories'
import { ProductsManager } from '@/components/admin/products-manager'

export const dynamic = 'force-dynamic'

export default async function AdminProductsPage() {
  const initial = await productRepository.findAllForAdminPaginated({ page: 1, limit: 20 })
  return <ProductsManager initial={initial} />
}
