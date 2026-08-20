import { productRepository, tenantRepository } from '@/lib/repositories'
import { getBaseUrl } from '@/lib/utils/base-url'
import { isSoldOut } from '@/lib/product-availability'

export const dynamic = 'force-dynamic'

const xml = (value: unknown) =>
  String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;')

export async function GET() {
  const [catalog, store, baseUrl] = await Promise.all([
    productRepository.findAllPaginated({ onlyActive: true, page: 1, limit: 100 }),
    tenantRepository.current(),
    getBaseUrl(),
  ])
  const items = catalog.products.map((product) => {
    const price = product.discountPrice ?? product.price
    const image = product.images[0]?.startsWith('http')
      ? product.images[0]
      : `${baseUrl}${product.images[0] ?? '/placeholder.svg'}`
    return `<item>
<g:id>${xml(product.id)}</g:id>
<title>${xml(product.name)}</title>
<description>${xml(product.shortDescription)}</description>
<link>${xml(`${baseUrl}/produtos/${product.slug}`)}</link>
<g:image_link>${xml(image)}</g:image_link>
<g:availability>${isSoldOut(product) ? 'out_of_stock' : 'in_stock'}</g:availability>
<g:condition>new</g:condition>
<g:price>${(price / 100).toFixed(2)} BRL</g:price>
<g:brand>${xml(store.name)}</g:brand>
${product.barcode ? `<g:gtin>${xml(product.barcode)}</g:gtin>` : '<g:identifier_exists>false</g:identifier_exists>'}
</item>`
  }).join('')
  const body = `<?xml version="1.0" encoding="UTF-8"?><rss xmlns:g="http://base.google.com/ns/1.0" version="2.0"><channel><title>${xml(store.name)}</title><link>${xml(baseUrl)}</link><description>Catálogo de produtos</description>${items}</channel></rss>`
  return new Response(body, {
    headers: {
      'content-type': 'application/xml; charset=utf-8',
      'cache-control': 'public, max-age=900, stale-while-revalidate=3600',
    },
  })
}
