import { NextResponse } from 'next/server'
import { eventSchema } from '@/lib/validations/event'
import { eventRepository } from '@/lib/repositories'
import { readJson, withAdminSession } from '@/lib/api/route-helpers'

/** Lista paginada de eventos (admin — inclui inativos). */
export const GET = withAdminSession(({ request }) => {
  const { searchParams } = new URL(request.url)
  return eventRepository.findAllPaginated({
    page: Number(searchParams.get('page') ?? '1'),
    limit: Number(searchParams.get('limit') ?? '20'),
  })
})

/** Cria um novo evento. */
export const POST = withAdminSession(async ({ request }) => {
  const parsed = eventSchema.safeParse(await readJson(request))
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
})
