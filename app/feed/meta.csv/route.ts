import { productRepository } from '@/lib/repositories'
import { getBaseUrl } from '@/lib/utils/base-url'
import { csvFile, csvResponse } from '@/lib/utils/csv'
import { isSoldOut } from '@/lib/product-availability'

export const dynamic = 'force-dynamic'

export async function GET() {
  const [catalog, baseUrl] = await Promise.all([
    productRepository.findAllPaginated({ onlyActive: true, page: 1, limit: 100 }),
    getBaseUrl(),
  ])
  const body = csvFile(
    ['id', 'title', 'description', 'availability', 'condition', 'price', 'link', 'image_link', 'brand', 'gtin'],
    catalog.products.map((product) => [
      product.id,
      product.name,
      product.shortDescription,
      isSoldOut(product) ? 'out of stock' : 'in stock',
      'new',
      `${((product.discountPrice ?? product.price) / 100).toFixed(2)} BRL`,
      `${baseUrl}/produtos/${product.slug}`,
      product.images[0]?.startsWith('http') ? product.images[0] : `${baseUrl}${product.images[0] ?? '/placeholder.svg'}`,
      '',
      product.barcode ?? '',
    ]),
  )
  return csvResponse('catalogo-meta.csv', body)
}
