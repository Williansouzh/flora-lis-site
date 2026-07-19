import { NextResponse } from 'next/server'
import { deliveryZoneRepository } from '@/lib/repositories'
import { readJson, withAdminSession } from '@/lib/api/route-helpers'
import type { DeliveryZoneInput } from '@/lib/repositories/delivery-zone.repository.api'

export const PUT = withAdminSession<{ id: string }>(async ({ request, context }) => {
  const { id } = await context.params
  const { name, zipStart, zipEnd, fee, isActive } = (await readJson(
    request,
  )) as Record<string, unknown>

  const patch: Partial<DeliveryZoneInput> = {}
  if (typeof name === 'string') patch.name = name
  if (typeof zipStart === 'string') patch.zipStart = zipStart
  if (typeof zipEnd === 'string') patch.zipEnd = zipEnd
  if (typeof fee === 'number') patch.fee = fee
  if (typeof isActive === 'boolean') patch.isActive = isActive
  return deliveryZoneRepository.update(id, patch)
})

export const DELETE = withAdminSession<{ id: string }>(async ({ context }) => {
  const { id } = await context.params
  await deliveryZoneRepository.remove(id)
  return new NextResponse(null, { status: 204 })
})
