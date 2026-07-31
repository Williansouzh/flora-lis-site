import { NextResponse } from 'next/server'
import { loginAdmin } from '@/lib/services/auth.service'
import { loginSchema } from '@/lib/validations/auth'

/** Login por endpoint estável: não depende do id versionado de Server Actions. */
export async function POST(request: Request) {
  const parsed = loginSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ error: 'Preencha e-mail e senha válidos.' }, { status: 422 })
  }

  const result = await loginAdmin(parsed.data.email, parsed.data.password)
  if (result.status === 'invalid_credentials') {
    return NextResponse.json({ error: 'E-mail ou senha incorretos.' }, { status: 401 })
  }
  if (result.status === 'store_unavailable') {
    return NextResponse.json({ redirectTo: '/admin/loja-suspensa' }, { status: 403 })
  }
  if (result.status === 'two_factor_required') {
    return NextResponse.json({ pendingToken: result.pendingToken })
  }
  return NextResponse.json({
    redirectTo: result.role === 'superadmin' ? '/admin/plataforma' : '/admin/dashboard',
  })
}
