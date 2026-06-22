import { NextResponse } from 'next/server'
import { eventRegistrationSchema } from '@/lib/validations/event'
import { eventRepository } from '@/lib/repositories'
import { ApiError } from '@/lib/api/client'

/** Inscrição pública em um evento/workshop (encaminha para a API). */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Corpo inválido.' }, { status: 400 })
  }

  const parsed = eventRegistrationSchema.safeParse({
    ...(body as object),
    eventId: id,
  })
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Dados inválidos.', issues: parsed.error.flatten() },
      { status: 422 },
    )
  }

  try {
    const event = await eventRepository.register(id, {
      name: parsed.data.name,
      phone: parsed.data.phone,
      email: parsed.data.email || undefined,
    })
    return NextResponse.json({ event }, { status: 201 })
  } catch (error) {
    if (error instanceof ApiError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }
    return NextResponse.json(
      { error: 'Não foi possível concluir a inscrição.' },
      { status: 500 },
    )
  }
}
