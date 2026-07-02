import { NextResponse } from 'next/server'
import { productSchema } from '@/lib/validations/product'
import { productRepository } from '@/lib/repositories'
import { requireAdminSession } from '@/lib/services/auth.service'
import { ApiError } from '@/lib/api/client'

/** Lista paginada de produtos para o painel (inclui inativos e custo). */
export async function GET(request: Request) {
  const session = await requireAdminSession()
  if (!session) {
    return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 })
  }
  const { searchParams } = new URL(request.url)
  const data = await productRepository.findAllForAdminPaginated({
    page: Number(searchParams.get('page') ?? '1'),
    limit: Number(searchParams.get('limit') ?? '20'),
    search: searchParams.get('search') ?? undefined,
  })
  return NextResponse.json(data)
}

/** Cria um novo produto. */
export async function POST(request: Request) {
  const session = await requireAdminSession()
  if (!session) {
    return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Corpo inválido.' }, { status: 400 })
  }

  const parsed = productSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Dados inválidos.', issues: parsed.error.flatten() },
      { status: 422 },
    )
  }

  try {
    const product = await productRepository.create({
      ...parsed.data,
      discountPrice: parsed.data.discountPrice ?? null,
    })
    return NextResponse.json({ product }, { status: 201 })
  } catch (err) {
    // Repassa erros de negócio da API (ex.: limite de produtos do plano).
    if (err instanceof ApiError) {
      return NextResponse.json({ error: err.message }, { status: err.status })
    }
    throw err
  }
}
