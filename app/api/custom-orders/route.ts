import { NextResponse } from 'next/server'
import { apiFetch, ApiError } from '@/lib/api/client'
import { withAdminSession } from '@/lib/api/route-helpers'

/** Envia um pedido personalizado/cesta montada no configurador (público). */
export async function POST(request: Request) {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Corpo inválido.' }, { status: 400 })
  }

  try {
    const { request: created } = await apiFetch<{ request: unknown }>('/custom-orders', {
      method: 'POST',
      body,
    })
    return NextResponse.json({ request: created }, { status: 201 })
  } catch (e) {
    if (e instanceof ApiError) return NextResponse.json({ error: e.message }, { status: e.status })
    return NextResponse.json({ error: 'Erro ao enviar pedido personalizado.' }, { status: 500 })
  }
}

/** Lista solicitações de pedido personalizado, com filtro opcional por status (admin). */
export const GET = withAdminSession(({ request }) => {
  const { searchParams } = new URL(request.url)
  const status = searchParams.get('status')
  return apiFetch('/custom-orders', {
    auth: 'admin',
    query: {
      page: searchParams.get('page') ?? 1,
      limit: searchParams.get('limit') ?? 20,
      ...(status ? { status } : {}),
    },
  })
})
