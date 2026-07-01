import { NextResponse } from 'next/server'
import { eventSchema } from '@/lib/validations/event'
import { eventRepository } from '@/lib/repositories'
import { requireAdminSession } from '@/lib/services/auth.service'

/** Lista paginada de eventos (admin — inclui inativos). */
export async function GET(request: Request) {
  const session = await requireAdminSession()
  if (!session) {
    return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 })
  }
  const { searchParams } = new URL(request.url)
  const data = await eventRepository.findAllPaginated({
    page: Number(searchParams.get('page') ?? '1'),
    limit: Number(searchParams.get('limit') ?? '20'),
  })
  return NextResponse.json(data)
}

/** Cria um novo evento. */
export async function POST(request: Request) {
  const session = await requireAdminSession()
  if (!session) {
    return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Corpo inválido.' }, { status: 400 })
  }

  const parsed = eventSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Dados inválidos.', issues: parsed.error.flatten() },
      { status: 422 },
    )
  }

  // Preço chega em reais do formulário; persistimos em centavos.
  const event = await eventRepository.create({
    ...parsed.data,
    price: Math.round(parsed.data.price * 100),
  })
  return NextResponse.json({ event }, { status: 201 })
}
