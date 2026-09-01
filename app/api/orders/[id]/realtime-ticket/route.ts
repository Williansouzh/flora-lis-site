import { NextResponse } from 'next/server'
import { apiFetch, type ApiV1RequestPath } from '@/lib/api/client'
import { getTenantHost } from '@/lib/api/public-cache'

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params
  const token = new URL(request.url).searchParams.get('token')
  if (!token) return NextResponse.json({ error: 'Token ausente.' }, { status: 401 })
  const path = `/orders/${encodeURIComponent(id)}/realtime-ticket` as ApiV1RequestPath
  const result = await apiFetch<{ ticket: string }>(path, {
    query: { token },
    host: await getTenantHost(),
  })
  return NextResponse.json(result)
}
