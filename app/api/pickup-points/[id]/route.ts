import { NextResponse } from 'next/server'
import { pickupPointSchema } from '@/lib/validations/pickup-point'
import { pickupPointRepository } from '@/lib/repositories'
import { requireAdminSession } from '@/lib/services/auth.service'

/** Atualiza um ponto de retirada. */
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

  const parsed = pickupPointSchema.safeParse(body)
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
  return NextResponse.json({ pickupPoint })
}

/** Remove um ponto de retirada. */
export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await requireAdminSession()
  if (!session) {
    return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 })
  }
  const { id } = await params
  const ok = await pickupPointRepository.delete(id)
  if (!ok) {
    return NextResponse.json({ error: 'Ponto não encontrado.' }, { status: 404 })
  }
  return NextResponse.json({ success: true })
}
