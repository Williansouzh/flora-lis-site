import { NextResponse } from 'next/server'
import { createOrderSchema } from '@/lib/validations/checkout'
import { createOrder, OrderError } from '@/lib/services/order.service'
import { orderRepository } from '@/lib/repositories'
import { getCurrentSession } from '@/lib/services/auth.service'

/** Cria um novo pedido (público — usado pelo checkout). */
export async function POST(request: Request) {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Corpo inválido.' }, { status: 400 })
  }

  const parsed = createOrderSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Dados inválidos.', issues: parsed.error.flatten() },
      { status: 422 },
    )
  }

  try {
    const order = await createOrder(parsed.data)
    return NextResponse.json({ order }, { status: 201 })
  } catch (error) {
    if (error instanceof OrderError) {
      return NextResponse.json({ error: error.message }, { status: 409 })
    }
    console.log('[v0] Erro ao criar pedido:', error)
    return NextResponse.json(
      { error: 'Não foi possível criar o pedido.' },
      { status: 500 },
    )
  }
}

/** Lista todos os pedidos (somente admin). */
export async function GET() {
  const session = await getCurrentSession()
  if (!session || session.role !== 'admin') {
    return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 })
  }
  const orders = await orderRepository.findAll()
  return NextResponse.json({ orders })
}
