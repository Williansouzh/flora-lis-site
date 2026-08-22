import { NextResponse } from 'next/server'
import { deliveryZoneRepository } from '@/lib/repositories'
import { ApiError } from '@/lib/api/client'
import { readJson, withAdminSession } from '@/lib/api/route-helpers'

export const GET = withAdminSession(async () => ({
  zones: await deliveryZoneRepository.findAll(),
}))

export const POST = withAdminSession(async ({ request }) => {
  const { name, zipStart, zipEnd, fee, isActive } = (await readJson(
    request,
  )) as Record<string, unknown>
  if (
    typeof name !== 'string' ||
    typeof zipStart !== 'string' ||
    typeof zipEnd !== 'string' ||
    typeof fee !== 'number'
  ) {
    throw new ApiError(422, 'VALIDATION_FAILED', 'Campos obrigatórios ausentes.')
  }
  const zone = await deliveryZoneRepository.create({
    name,
    zipStart,
    zipEnd,
    fee,
    isActive: typeof isActive === 'boolean' ? isActive : undefined,
  })
  return NextResponse.json(zone, { status: 201 })
})
