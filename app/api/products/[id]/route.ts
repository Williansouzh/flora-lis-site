import { NextResponse } from 'next/server'
import { productSchema } from '@/lib/validations/product'
import { productRepository } from '@/lib/repositories'
import { requireAdminSession } from '@/lib/services/auth.service'

/** Atualiza um produto. */
export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await requireAdminSession()
  if (!session) {
    return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 })
  }

  const { id } = await params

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

  const product = await productRepository.update(id, {
    ...parsed.data,
    discountPrice: parsed.data.discountPrice ?? null,
  })
  if (!product) {
    return NextResponse.json(
      { error: 'Produto não encontrado.' },
      { status: 404 },
    )
  }
  return NextResponse.json({ product })
}

/** Remove um produto. */
export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await requireAdminSession()
  if (!session) {
    return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 })
  }

  const { id } = await params
  const ok = await productRepository.delete(id)
  if (!ok) {
    return NextResponse.json(
      { error: 'Produto não encontrado.' },
      { status: 404 },
    )
  }
  return NextResponse.json({ success: true })
}
