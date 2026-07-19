import { NextResponse } from 'next/server'
import { pickupPointSchema } from '@/lib/validations/pickup-point'
import { pickupPointRepository } from '@/lib/repositories'
import { readJson, withAdminSession } from '@/lib/api/route-helpers'

/** Atualiza um ponto de retirada. */
export const PUT = withAdminSession<{ id: string }>(async ({ request, context }) => {
  const { id } = await context.params
  const parsed = pickupPointSchema.safeParse(await readJson(request))
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Dados inválidos.', issues: parsed.error.flatten() },
      { status: 422 },
    )
  }
  const pickupPoint = await pickupPointRepository.update(id, parsed.data)
  if (!pickupPoint) {
    return NextResponse.json({ error: 'Ponto não encontrado.' }, { status: 404 })
  }
  return { pickupPoint }
})

/** Remove um ponto de retirada. */
export const DELETE = withAdminSession<{ id: string }>(async ({ context }) => {
  const { id } = await context.params
  const ok = await pickupPointRepository.delete(id)
  if (!ok) {
    return NextResponse.json({ error: 'Ponto não encontrado.' }, { status: 404 })
  }
  return { success: true }
})
