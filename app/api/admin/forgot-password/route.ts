import { NextResponse } from 'next/server'
import { apiFetch, ApiError } from '@/lib/api/client'

/** Solicita o email de redefinição de senha do admin (público). */
export async function POST(request: Request) {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Corpo inválido.' }, { status: 400 })
  }

  const { email } = body as Record<string, unknown>
  if (typeof email !== 'string' || !email.includes('@')) {
    return NextResponse.json({ error: 'Email inválido.' }, { status: 422 })
  }

  try {
    await apiFetch('/auth/admin/forgot-password', { method: 'POST', body: { email } })
  } catch (err) {
    // 429 (rate limit) é o único erro que interessa repassar; o resto é
    // silencioso de propósito (não revelar emails cadastrados).
    if (err instanceof ApiError && err.status === 429) {
      return NextResponse.json(
        { error: 'Muitas tentativas. Aguarde um minuto.' },
        { status: 429 },
      )
    }
  }
  return NextResponse.json({ ok: true })
}
