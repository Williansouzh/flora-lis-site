import { NextResponse } from 'next/server'
import { apiFetch } from '@/lib/api/client'
import { requireAdminSession } from '@/lib/services/auth.service'

export async function GET(request: Request) {
  const session = await requireAdminSession()
  if (!session) return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 })
  const { searchParams } = new URL(request.url)
  const data = await apiFetch(`/reviews/approved?page=${searchParams.get('page') ?? 1}&limit=${searchParams.get('limit') ?? 20}`, { auth: 'admin' })
  return NextResponse.json(data)
}
