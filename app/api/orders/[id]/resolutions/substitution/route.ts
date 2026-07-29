import { NextResponse } from 'next/server'
import { z } from 'zod'
import { orderRepository } from '@/lib/repositories'
import { readJson, withAdminSession } from '@/lib/api/route-helpers'

const substitutionSchema = z.object({
  originalProductId: z.string().min(1),
  substituteProductId: z.string().min(1),
  quantity: z.number().int().positive(),
  reason: z.string().trim().min(3).max(500),
  restockOriginal: z.boolean().optional(),
})

export const POST = withAdminSession<{ id: string }>(async ({ request, context }) => {
  const { id } = await context.params
  const parsed = substitutionSchema.safeParse(await readJson(request))
  if (!parsed.success) {
    return NextResponse.json({ error: 'Dados de substituição inválidos.' }, { status: 422 })
  }
  const order = await orderRepository.substitute(id, parsed.data)
  return { order }
})
