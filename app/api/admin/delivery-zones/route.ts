import { NextResponse } from 'next/server'
import { deliveryZoneRepository } from '@/lib/repositories'
import { requireAdminSession } from '@/lib/services/auth.service'
import { ApiError } from '@/lib/api/client'

export async function GET() {
  const session = await requireAdminSession()
  if (!session) {
    return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 })
  }
  const zones = await deliveryZoneRepository.findAll()
  return NextResponse.json({ zones })
}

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

  const { name, zipStart, zipEnd, fee, isActive } = body as Record<string, unknown>
  if (
    typeof name !== 'string' ||
    typeof zipStart !== 'string' ||
    typeof zipEnd !== 'string' ||
    typeof fee !== 'number'
  ) {
    return NextResponse.json({ error: 'Campos obrigatórios ausentes.' }, { status: 422 })
  }

  try {
    const zone = await deliveryZoneRepository.create({
      name,
      zipStart,
      zipEnd,
      fee,
      isActive: typeof isActive === 'boolean' ? isActive : undefined,
    })
    return NextResponse.json(zone, { status: 201 })
  } catch (err) {
    if (err instanceof ApiError) {
      return NextResponse.json({ error: err.message }, { status: err.status })
    }
    throw err
  }
}
