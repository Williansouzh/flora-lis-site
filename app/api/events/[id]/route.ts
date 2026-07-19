import { NextResponse } from 'next/server'
import { eventRepository } from '@/lib/repositories'
import { readJson, withAdminSession } from '@/lib/api/route-helpers'
import { eventSchema } from '@/lib/validations/event'

export const PUT = withAdminSession<{ id: string }>(async ({ request, context }) => {
  const { id } = await context.params
  const parsed = eventSchema.safeParse(await readJson(request))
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
  return { event: updated }
})

export const DELETE = withAdminSession<{ id: string }>(async ({ context }) => {
  const { id } = await context.params
  const ok = await eventRepository.delete(id)
  if (!ok) {
    return NextResponse.json({ error: 'Evento não encontrado.' }, { status: 404 })
  }
  return { success: true }
})
