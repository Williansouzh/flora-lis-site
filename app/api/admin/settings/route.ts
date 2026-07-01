import { NextResponse } from 'next/server'
import { settingsRepository } from '@/lib/repositories'
import { requireAdminSession } from '@/lib/services/auth.service'

export async function GET() {
  const session = await requireAdminSession()
  if (!session) {
    return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 })
  }
  const settings = await settingsRepository.getAdmin()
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

  const {
    giftCardPrice,
    deliveryFee,
    alertEmails,
    paymentGateway,
    mercadoPagoAccessToken,
    whatsappNumber,
    deliveryTimeCutoffHour,
  } = body as Record<string, unknown>

  if (typeof giftCardPrice !== 'number' || !Number.isInteger(giftCardPrice) || giftCardPrice < 0) {
    return NextResponse.json(
      { error: 'giftCardPrice deve ser um inteiro ≥ 0 (centavos).' },
      { status: 422 },
    )
  }

  const patch: Parameters<typeof settingsRepository.update>[0] = { giftCardPrice }
  if (typeof deliveryFee === 'number' && Number.isInteger(deliveryFee) && deliveryFee >= 0) {
    patch.deliveryFee = deliveryFee
  }
  if (typeof alertEmails === 'string') patch.alertEmails = alertEmails
  if (paymentGateway === 'none' || paymentGateway === 'mercadopago') patch.paymentGateway = paymentGateway
  if (typeof mercadoPagoAccessToken === 'string') patch.mercadoPagoAccessToken = mercadoPagoAccessToken
  if (typeof whatsappNumber === 'string') patch.whatsappNumber = whatsappNumber
  if (typeof deliveryTimeCutoffHour === 'number' && deliveryTimeCutoffHour >= 0 && deliveryTimeCutoffHour <= 23) {
    patch.deliveryTimeCutoffHour = deliveryTimeCutoffHour
  }

  const settings = await settingsRepository.update(patch)
  return NextResponse.json({ settings })
}
