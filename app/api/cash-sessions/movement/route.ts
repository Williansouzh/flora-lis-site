import { NextResponse } from 'next/server'
import { z } from 'zod'
import { readJson, withPosSession } from '@/lib/api/route-helpers'
import { cashSessionRepository } from '@/lib/repositories'

const schema = z.object({
  type: z.enum(['sangria', 'suprimento']),
  amount: z.number().int().positive(),
  reason: z.string().max(200).optional(),
})

export const POST = withPosSession(async ({ request }) => {
  const parsed = schema.safeParse(await readJson(request))
  if (!parsed.success) {
    return NextResponse.json({ error: 'Movimento de caixa inválido.' }, { status: 422 })
  }
  return cashSessionRepository.movement(parsed.data)
})
