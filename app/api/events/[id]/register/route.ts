import { NextResponse } from 'next/server'
import { eventRegistrationSchema } from '@/lib/validations/event'
import { eventRepository } from '@/lib/repositories'

/** Inscrição pública em um evento/workshop. */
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

  const parsed = eventRegistrationSchema.safeParse({ ...(body as object), eventId: id })
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Dados inválidos.', issues: parsed.error.flatten() },
      { status: 422 },
    )
  }

  const event = await eventRepository.findById(id)
  if (!event || !event.isActive) {
    return NextResponse.json(
      { error: 'Evento não encontrado.' },
      { status: 404 },
    )
  }

  try {
    const updated = await eventRepository.register(id)
    return NextResponse.json({ event: updated }, { status: 201 })
  } catch {
    return NextResponse.json(
      { error: 'Evento esgotado. Não há mais vagas.' },
      { status: 409 },
    )
  }
}
