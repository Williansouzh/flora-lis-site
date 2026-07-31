import { NextResponse } from 'next/server'
import { verifyAdminOtp } from '@/lib/services/auth.service'

export async function POST(request: Request) {
  const body = await request.json().catch(() => null) as { pendingToken?: string; code?: string } | null
  const pendingToken = body?.pendingToken?.trim() ?? ''
  const code = body?.code?.replace(/\D/g, '') ?? ''
  if (!pendingToken || code.length !== 6) {
    return NextResponse.json({ error: 'Digite o código de 6 dígitos.' }, { status: 422 })
  }
  const result = await verifyAdminOtp(pendingToken, code)
  if (result.status === 'invalid') {
    return NextResponse.json({ error: 'Código inválido ou expirado.' }, { status: 401 })
  }
  return NextResponse.json({
    redirectTo: result.role === 'superadmin' ? '/admin/plataforma' : '/admin/dashboard',
  })
}
