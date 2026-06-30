import { NextResponse, type NextRequest } from 'next/server'
import { couponRepository } from '@/lib/repositories'

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl
  const code = searchParams.get('code') ?? ''
  const subtotal = parseInt(searchParams.get('subtotal') ?? '0', 10)

  if (!code) {
    return NextResponse.json({ error: 'Código do cupom é obrigatório.' }, { status: 400 })
  }

  try {
    const result = await couponRepository.validate(code, subtotal)
    return NextResponse.json(result)
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Cupom inválido.'
    return NextResponse.json({ error: msg }, { status: 400 })
  }
}
