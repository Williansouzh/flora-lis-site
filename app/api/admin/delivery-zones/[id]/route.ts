import { NextResponse } from 'next/server'
import { deliveryZoneRepository } from '@/lib/repositories'
import { requireAdminSession } from '@/lib/services/auth.service'
import { ApiError } from '@/lib/api/client'
import type { DeliveryZoneInput } from '@/lib/repositories/delivery-zone.repository.api'

type RouteContext = { params: Promise<{ id: string }> }

export async function PUT(request: Request, { params }: RouteContext) {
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

  const { name, zipStart, zipEnd, fee, isActive } = body as Record<string, unknown>
  const patch: Partial<DeliveryZoneInput> = {}
  if (typeof name === 'string') patch.name = name
  if (typeof zipStart === 'string') patch.zipStart = zipStart
  if (typeof zipEnd === 'string') patch.zipEnd = zipEnd
  if (typeof fee === 'number') patch.fee = fee
  if (typeof isActive === 'boolean') patch.isActive = isActive

  try {
    const zone = await deliveryZoneRepository.update(id, patch)
    return NextResponse.json(zone)
  } catch (err) {
    if (err instanceof ApiError) {
      return NextResponse.json({ error: err.message }, { status: err.status })
    }
    throw err
  }
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  const session = await requireAdminSession()
  if (!session) {
    return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 })
  }
  const { id } = await params

  try {
    await deliveryZoneRepository.remove(id)
    return new NextResponse(null, { status: 204 })
  } catch (err) {
    if (err instanceof ApiError) {
      return NextResponse.json({ error: err.message }, { status: err.status })
    }
    throw err
  }
}
