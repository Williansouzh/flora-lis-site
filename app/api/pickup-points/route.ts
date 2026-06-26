import { NextResponse } from 'next/server'
import { pickupPointSchema } from '@/lib/validations/pickup-point'
import { pickupPointRepository } from '@/lib/repositories'
import { requireAdminSession } from '@/lib/services/auth.service'

/** Lista pontos de retirada para o painel (inclui inativos). */
export async function GET() {
  const session = await requireAdminSession()
  if (!session) {
    return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 })
  }
  const pickupPoints = await pickupPointRepository.findAllForAdmin()
  return NextResponse.json({ pickupPoints })
}

/** Cria um ponto de retirada. */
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

  const parsed = pickupPointSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Dados inválidos.', issues: parsed.error.flatten() },
      { status: 422 },
    )
  }

  const pickupPoint = await pickupPointRepository.create(parsed.data)
  return NextResponse.json({ pickupPoint }, { status: 201 })
}
