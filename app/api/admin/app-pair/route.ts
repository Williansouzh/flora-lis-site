import { NextResponse } from 'next/server'
import { exchangeAppPairing } from '@/lib/services/auth.service'

/**
 * Entrada do app Minhas Lojas pelo QR code de "App móvel". Cria a mesma
 * sessão do login (cookie + CSRF); fica fora do `withAdminSession` porque é
 * justamente o que cria a sessão, como `verify-otp`.
 */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null) as { code?: unknown } | null
  const code = typeof body?.code === 'string' ? body.code.trim() : ''
  if (!/^[a-f0-9]{64}$/.test(code)) {
    return NextResponse.json({ error: 'QR code inválido.' }, { status: 422 })
  }

  const result = await exchangeAppPairing(code)
  if (result.status === 'invalid') {
    return NextResponse.json(
      { error: 'QR code expirado ou já usado. Gere outro no painel.' },
      { status: 401 },
    )
  }
  return NextResponse.json({ ok: true })
}
