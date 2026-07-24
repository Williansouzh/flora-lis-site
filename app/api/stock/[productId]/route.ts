import { NextResponse } from 'next/server'
import { apiFetch } from '@/lib/api/client'
import { readJson, withAdminSession } from '@/lib/api/route-helpers'

/**
 * BFF de estoque (admin). Encaminha as operações para a API NestJS com o token
 * de admin (cookie httpOnly).
 *   GET  → histórico de movimentações do produto
 *   POST → { action: 'restock' | 'adjust' | 'loss', quantity?/delta?, note? }
 */
export const GET = withAdminSession<{ productId: string }>(async ({ context }) => {
  const { productId } = await context.params
  const [movements, lots] = await Promise.all([
    apiFetch<{ movements: unknown[] }>(`/stock/${productId}/movements`, { auth: 'admin' }),
    apiFetch<{ lots: unknown[] }>(`/stock/${productId}/lots`, { auth: 'admin' }),
  ])
  return { ...movements, ...lots }
})

const ACTION_PATH: Record<string, 'restock' | 'adjust' | 'loss'> = {
  restock: 'restock',
  adjust: 'adjust',
  loss: 'loss',
}

export const POST = withAdminSession<{ productId: string }>(async ({ request, context }) => {
  const { productId } = await context.params
  const body = (await readJson(request)) as {
    action?: string
    quantity?: number
    delta?: number
    note?: string
    expiresAt?: string
    cost?: number
  }

  const path = body.action ? ACTION_PATH[body.action] : undefined
  if (!path) {
    return NextResponse.json({ error: 'Ação inválida.' }, { status: 400 })
  }

  const payload =
    body.action === 'adjust'
      ? { delta: body.delta, note: body.note }
      : body.action === 'restock'
        ? {
            quantity: body.quantity,
            note: body.note,
            expiresAt: body.expiresAt || undefined,
            cost: body.cost,
          }
        : { quantity: body.quantity, note: body.note }

  const data = await apiFetch(`/stock/${productId}/${path}`, {
    method: 'POST',
    body: payload,
    auth: 'admin',
  })
  return NextResponse.json(data, { status: 201 })
})
