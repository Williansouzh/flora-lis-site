import { NextResponse } from 'next/server'
import { apiFetch, ApiError } from '@/lib/api/client'
import { requireAdminSession } from '@/lib/services/auth.service'

/**
 * BFF de perecibilidade (admin): lotes que vencem nos próximos `days` dias.
 *   GET /api/stock/expiring?days=7
 */
export async function GET(request: Request) {
  const session = await requireAdminSession()
  if (!session) {
    return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 })
  }
  const days = new URL(request.url).searchParams.get('days') ?? '7'
  try {
    const data = await apiFetch<{ lots: unknown[] }>(`/stock/expiring?days=${days}`, {
      auth: 'admin',
    })
    return NextResponse.json(data)
  } catch (error) {
    if (error instanceof ApiError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }
    return NextResponse.json({ error: 'Erro ao buscar lotes a vencer.' }, { status: 500 })
  }
}
