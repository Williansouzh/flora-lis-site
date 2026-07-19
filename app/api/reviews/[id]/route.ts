import { NextResponse } from 'next/server'
import { apiFetch } from '@/lib/api/client'
import { withAdminSession } from '@/lib/api/route-helpers'

export const PATCH = withAdminSession<{ id: string }>(async ({ context }) => {
  const { id } = await context.params
  const { review } = await apiFetch<{ review: unknown }>(`/reviews/${id}/approve`, {
    method: 'PATCH',
    auth: 'admin',
  })
  return { review }
})

export const DELETE = withAdminSession<{ id: string }>(async ({ context }) => {
  const { id } = await context.params
  await apiFetch(`/reviews/${id}`, { method: 'DELETE', auth: 'admin' })
  return new NextResponse(null, { status: 204 })
})
