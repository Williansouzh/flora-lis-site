import { couponRepository } from '@/lib/repositories'
import { readJson, withAdminSession } from '@/lib/api/route-helpers'
import type { UpdateCouponInput } from '@/lib/repositories/coupon.repository.api'

export const PUT = withAdminSession<{ id: string }>(async ({ request, context }) => {
  const { id } = await context.params
  // A validação de shape do cupom é feita pela API NestJS (DTO).
  const coupon = await couponRepository.update(id, (await readJson(request)) as UpdateCouponInput)
  return { coupon }
})

export const DELETE = withAdminSession<{ id: string }>(async ({ context }) => {
  const { id } = await context.params
  await couponRepository.remove(id)
  return { success: true }
})
