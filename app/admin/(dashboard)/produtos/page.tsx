import { productRepository } from '@/lib/repositories'
import { ProductsManager } from '@/components/admin/products-manager'

export const dynamic = 'force-dynamic'

export default async function AdminProductsPage() {
  const products = await productRepository.findAllForAdmin()
  return <ProductsManager initial={products} />
}
