import { NextResponse } from 'next/server'
import { pickupPointSchema } from '@/lib/validations/pickup-point'
import { pickupPointRepository } from '@/lib/repositories'
import { readJson, withAdminSession } from '@/lib/api/route-helpers'

/** Lista pontos de retirada para o painel (inclui inativos). */
export const GET = withAdminSession(async () => ({
  pickupPoints: await pickupPointRepository.findAllForAdmin(),
}))

/** Cria um ponto de retirada. */
export const POST = withAdminSession(async ({ request }) => {
  const parsed = pickupPointSchema.safeParse(await readJson(request))
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Dados inválidos.', issues: parsed.error.flatten() },
      { status: 422 },
    )
  }
  const pickupPoint = await pickupPointRepository.create(parsed.data)
  return NextResponse.json({ pickupPoint }, { status: 201 })
})
