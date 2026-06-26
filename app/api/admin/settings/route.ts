import { NextResponse } from 'next/server'
import { settingsRepository } from '@/lib/repositories'
import { requireAdminSession } from '@/lib/services/auth.service'

export async function GET() {
  const session = await requireAdminSession()
  if (!session) {
    return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 })
  }
  const settings = await settingsRepository.get()
  return NextResponse.json({ settings })
}

export async function PUT(request: Request) {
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

  const { giftCardPrice } = body as { giftCardPrice?: unknown }
  if (typeof giftCardPrice !== 'number' || !Number.isInteger(giftCardPrice) || giftCardPrice < 0) {
    return NextResponse.json(
      { error: 'giftCardPrice deve ser um inteiro ≥ 0 (centavos).' },
      { status: 422 },
    )
  }

  const settings = await settingsRepository.update({ giftCardPrice })
  return NextResponse.json({ settings })
}
