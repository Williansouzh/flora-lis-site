import { NextResponse } from 'next/server'
import { apiFetch, ApiError } from '@/lib/api/client'
import { requireAdminSession } from '@/lib/services/auth.service'

/**
 * BFF de estoque (admin). Encaminha as operações para a API NestJS com o token
 * de admin (cookie httpOnly).
 *   GET  → histórico de movimentações do produto
 *   POST → { action: 'restock' | 'adjust' | 'loss', quantity?/delta?, note? }
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ productId: string }> },
) {
  const session = await requireAdminSession()
  if (!session) {
    return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 })
  }
  const { productId } = await params
  try {
    const [movements, lots] = await Promise.all([
      apiFetch<{ movements: unknown[] }>(`/stock/${productId}/movements`, {
        auth: 'admin',
      }),
      apiFetch<{ lots: unknown[] }>(`/stock/${productId}/lots`, { auth: 'admin' }),
    ])
    return NextResponse.json({ ...movements, ...lots })
  } catch (error) {
    if (error instanceof ApiError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }
    return NextResponse.json({ error: 'Erro ao buscar movimentações.' }, { status: 500 })
  }
}

const ACTION_PATH: Record<string, string> = {
  restock: 'restock',
  adjust: 'adjust',
  loss: 'loss',
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ productId: string }> },
) {
  const session = await requireAdminSession()
  if (!session) {
    return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 })
  }
  const { productId } = await params

  let body: {
    action?: string
    quantity?: number
    delta?: number
    note?: string
    expiresAt?: string
    cost?: number
  }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Corpo inválido.' }, { status: 400 })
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

  try {
    const data = await apiFetch(`/stock/${productId}/${path}`, {
      method: 'POST',
      body: payload,
      auth: 'admin',
    })
    return NextResponse.json(data, { status: 201 })
  } catch (error) {
    if (error instanceof ApiError) {
      return NextResponse.json(
        { error: error.message, issues: error.issues },
        { status: error.status },
      )
    }
    return NextResponse.json({ error: 'Erro ao atualizar estoque.' }, { status: 500 })
  }
}
