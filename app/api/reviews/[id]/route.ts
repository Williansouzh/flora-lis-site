import { NextResponse } from 'next/server'
import { apiFetch, ApiError } from '@/lib/api/client'
import { requireAdminSession } from '@/lib/services/auth.service'

export async function PATCH(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await requireAdminSession()
  if (!session) return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 })
  const { id } = await params
  try {
    const { review } = await apiFetch<{ review: unknown }>(`/reviews/${id}/approve`, { method: 'PATCH', auth: 'admin' })
    return NextResponse.json({ review })
  } catch (e) {
    if (e instanceof ApiError) return NextResponse.json({ error: e.message }, { status: e.status })
    return NextResponse.json({ error: 'Erro.' }, { status: 500 })
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await requireAdminSession()
  if (!session) return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 })
  const { id } = await params
  try {
    await apiFetch(`/reviews/${id}`, { method: 'DELETE', auth: 'admin' })
    return new Response(null, { status: 204 })
  } catch (e) {
    if (e instanceof ApiError) return NextResponse.json({ error: e.message }, { status: e.status })
    return NextResponse.json({ error: 'Erro.' }, { status: 500 })
  }
}
