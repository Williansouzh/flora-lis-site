import { NextResponse } from 'next/server'
import { apiFetch, ApiError } from '@/lib/api/client'

export async function POST(request: Request) {
  let body: unknown
  try { body = await request.json() }
  catch { return NextResponse.json({ error: 'Corpo inválido.' }, { status: 400 }) }

  try {
    const { review } = await apiFetch<{ review: unknown }>('/reviews', { method: 'POST', body })
    return NextResponse.json({ review }, { status: 201 })
  } catch (e) {
    if (e instanceof ApiError) return NextResponse.json({ error: e.message }, { status: e.status })
    return NextResponse.json({ error: 'Erro ao enviar avaliação.' }, { status: 500 })
  }
}
