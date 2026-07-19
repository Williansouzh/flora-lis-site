import { NextResponse } from 'next/server'
import { productSchema } from '@/lib/validations/product'
import { productRepository } from '@/lib/repositories'
import { readJson, withAdminSession } from '@/lib/api/route-helpers'

/** Atualiza um produto. */
export const PUT = withAdminSession<{ id: string }>(async ({ request, context }) => {
  const { id } = await context.params
  const parsed = productSchema.safeParse(await readJson(request))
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
    return NextResponse.json({ error: 'Produto não encontrado.' }, { status: 404 })
  }
  return NextResponse.json({ product })
})

/** Remove um produto. */
export const DELETE = withAdminSession<{ id: string }>(async ({ context }) => {
  const { id } = await context.params
  const ok = await productRepository.delete(id)
  if (!ok) {
    return NextResponse.json({ error: 'Produto não encontrado.' }, { status: 404 })
  }
  return NextResponse.json({ success: true })
})
