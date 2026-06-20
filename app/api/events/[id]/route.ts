import { NextResponse } from 'next/server'
import { eventRepository } from '@/lib/repositories'
import { requireAdminSession } from '@/lib/services/auth.service'
import { eventSchema } from '@/lib/validations/event'

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await requireAdminSession()
  if (!session) {
    return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 })
  }

  const { id } = await params
  const body = await request.json()
  const parsed = eventSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Dados inválidos.', issues: parsed.error.flatten() },
      { status: 422 },
    )
  }

  const { price, slug, ...rest } = parsed.data
  const updated = await eventRepository.update(id, {
    ...rest,
    slug: slug || undefined,
    price: Math.round(price * 100),
  })

  if (!updated) {
    return NextResponse.json({ error: 'Evento não encontrado.' }, { status: 404 })
  }
  return NextResponse.json({ event: updated })
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await requireAdminSession()
  if (!session) {
    return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 })
  }

  const { id } = await params
  const ok = await eventRepository.delete(id)
  if (!ok) {
    return NextResponse.json({ error: 'Evento não encontrado.' }, { status: 404 })
  }
  return NextResponse.json({ success: true })
}
