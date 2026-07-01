import { NextResponse } from 'next/server'
import { apiFetch, ApiError } from '@/lib/api/client'
import { requireAdminSession } from '@/lib/services/auth.service'

/**
 * BFF (admin): quantidade de produtos com estoque baixo no catálogo inteiro.
 *   GET /api/stock/low-count
 */
export async function GET() {
  const session = await requireAdminSession()
  if (!session) {
    return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 })
  }
  try {
    const data = await apiFetch<{ count: number }>('/stock/low/count', {
      auth: 'admin',
    })
    return NextResponse.json(data)
  } catch (error) {
    if (error instanceof ApiError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }
    return NextResponse.json(
      { error: 'Erro ao contar estoque baixo.' },
      { status: 500 },
    )
  }
}
