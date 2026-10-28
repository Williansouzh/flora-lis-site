import { NextResponse } from 'next/server'
import { z } from 'zod'
import { orderRepository } from '@/lib/repositories'
import { ApiError } from '@/lib/api/client'

const decisionSchema = z.object({
  token: z.string().min(8).max(200),
  approve: z.boolean(),
  comment: z.string().trim().max(1000).optional(),
})

/**
 * Resposta do cliente à foto do buquê (público). Quem autoriza é o token do
 * acompanhamento — conferido na API, que também limita as tentativas.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params
  const parsed = decisionSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ error: 'Resposta inválida.' }, { status: 422 })
  }
  try {
    const order = await orderRepository.decideBouquet(id, parsed.data)
    return NextResponse.json({ order })
  } catch (err) {
    if (err instanceof ApiError) {
      return NextResponse.json({ error: err.message }, { status: err.status })
    }
    throw err
  }
}
