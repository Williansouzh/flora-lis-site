import { NextResponse } from 'next/server'
import { z } from 'zod'
import { orderRepository } from '@/lib/repositories'
import { requireAdminSession } from '@/lib/services/auth.service'
import { ORDER_STATUSES } from '@/types/order'

const statusSchema = z.object({ status: z.enum(ORDER_STATUSES) })

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await requireAdminSession()
  if (!session) {
    return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 })
  }

  const { id } = await params
  const body = await request.json()
  const parsed = statusSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Status inválido.' }, { status: 422 })
  }

  const updated = await orderRepository.updateStatus(id, parsed.data.status)
  if (!updated) {
    return NextResponse.json({ error: 'Pedido não encontrado.' }, { status: 404 })
  }
  return NextResponse.json({ order: updated })
}
