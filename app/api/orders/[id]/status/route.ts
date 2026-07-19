import { NextResponse } from 'next/server'
import { z } from 'zod'
import { orderRepository } from '@/lib/repositories'
import { readJson, withAdminSession } from '@/lib/api/route-helpers'
import { ORDER_STATUSES } from '@/types/order'

const statusSchema = z.object({ status: z.enum(ORDER_STATUSES) })

export const PATCH = withAdminSession<{ id: string }>(async ({ request, context }) => {
  const { id } = await context.params
  const parsed = statusSchema.safeParse(await readJson(request))
  if (!parsed.success) {
    return NextResponse.json({ error: 'Status inválido.' }, { status: 422 })
  }

  const updated = await orderRepository.updateStatus(id, parsed.data.status)
  if (!updated) {
    return NextResponse.json({ error: 'Pedido não encontrado.' }, { status: 404 })
  }
  return { order: updated }
})
