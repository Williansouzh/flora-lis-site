import { NextResponse } from 'next/server'
import { deliveryZoneRepository } from '@/lib/repositories'
import { ApiError } from '@/lib/api/client'

/** Cotação pública de frete por CEP — usada pelo checkout. */
export async function GET(request: Request) {
  const cep = new URL(request.url).searchParams.get('cep') ?? ''

  try {
    const quote = await deliveryZoneRepository.quote(cep)
    return NextResponse.json(quote)
  } catch (err) {
    if (err instanceof ApiError) {
      return NextResponse.json({ error: err.message }, { status: err.status })
    }
    throw err
  }
}
