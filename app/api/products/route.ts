import { NextResponse } from 'next/server'
import { productSchema } from '@/lib/validations/product'
import { productRepository } from '@/lib/repositories'
import { readJson, withAdminSession, withPosSession } from '@/lib/api/route-helpers'

/** Lista paginada de produtos para o painel/PDV (o caixa lê para a comanda). */
export const GET = withPosSession(({ request }) => {
  const { searchParams } = new URL(request.url)
  return productRepository.findAllForAdminPaginated({
    page: Number(searchParams.get('page') ?? '1'),
    limit: Number(searchParams.get('limit') ?? '20'),
    search: searchParams.get('search') ?? undefined,
  })
})

/** Cria um novo produto. */
export const POST = withAdminSession(async ({ request }) => {
  const parsed = productSchema.safeParse(await readJson(request))
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Dados inválidos.', issues: parsed.error.flatten() },
      { status: 422 },
    )
  }
  // Erros de negócio (ex.: limite de produtos do plano) chegam como ApiError
  // e são repassados pelo wrapper com o status correto.
  const product = await productRepository.create({
    ...parsed.data,
    discountPrice: parsed.data.discountPrice ?? null,
  })
  return NextResponse.json({ product }, { status: 201 })
})
