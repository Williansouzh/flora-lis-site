import { NextResponse } from 'next/server'
import { productSchema } from '@/lib/validations/product'
import { productRepository } from '@/lib/repositories'
import { requireAdminSession } from '@/lib/services/auth.service'

/** Lista produtos para o painel (inclui inativos e custo). */
export async function GET() {
  const session = await requireAdminSession()
  if (!session) {
    return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 })
  }
  const products = await productRepository.findAllForAdmin()
  return NextResponse.json({ products })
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

  const product = await productRepository.create({
    ...parsed.data,
    discountPrice: parsed.data.discountPrice ?? null,
  })
  return NextResponse.json({ product }, { status: 201 })
}
