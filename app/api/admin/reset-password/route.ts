import { NextResponse } from 'next/server'
import { apiFetch, ApiError } from '@/lib/api/client'

/** Conclui a redefinição de senha com o token do email (público). */
export async function POST(request: Request) {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Corpo inválido.' }, { status: 400 })
  }

  const { token, password } = body as Record<string, unknown>
  if (typeof token !== 'string' || typeof password !== 'string' || password.length < 8) {
    return NextResponse.json(
      { error: 'Dados inválidos: a senha deve ter no mínimo 8 caracteres.' },
      { status: 422 },
    )
  }

  try {
    await apiFetch('/auth/admin/reset-password', {
      method: 'POST',
      body: { token, password },
    })
    return NextResponse.json({ ok: true })
  } catch (err) {
    if (err instanceof ApiError) {
      return NextResponse.json({ error: err.message }, { status: err.status })
    }
    throw err
  }
}
