import { NextResponse } from 'next/server'
import { z } from 'zod'
import { orderRepository } from '@/lib/repositories'
import { readJson, withAdminSession } from '@/lib/api/route-helpers'

const refundSchema = z.object({
  amount: z.number().int().positive(),
  reason: z.string().trim().min(3).max(500),
  items: z
    .array(
      z.object({
        productId: z.string().min(1),
        quantity: z.number().int().positive(),
      }),
    )
    .max(100)
    .optional(),
  restock: z.boolean().optional(),
})

export const POST = withAdminSession<{ id: string }>(async ({ request, context }) => {
  const { id } = await context.params
  const parsed = refundSchema.safeParse(await readJson(request))
  if (!parsed.success) {
    return NextResponse.json({ error: 'Dados de devolução inválidos.' }, { status: 422 })
  }
  const order = await orderRepository.refund(id, parsed.data)
  return { order }
})
