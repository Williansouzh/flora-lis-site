import { NextResponse } from 'next/server'
import { couponRepository } from '@/lib/repositories'
import { readJson, withAdminSession } from '@/lib/api/route-helpers'
import type { CreateCouponInput } from '@/lib/repositories/coupon.repository.api'

export const GET = withAdminSession(({ request }) => {
  const { searchParams } = new URL(request.url)
  return couponRepository.findAllPaginated(
    Number(searchParams.get('page') ?? '1'),
    Number(searchParams.get('limit') ?? '20'),
  )
})

export const POST = withAdminSession(async ({ request }) => {
  // A validação de shape do cupom é feita pela API NestJS (DTO).
  const coupon = await couponRepository.create((await readJson(request)) as CreateCouponInput)
  return NextResponse.json({ coupon }, { status: 201 })
})
