import { NextResponse } from 'next/server'
import { z } from 'zod'
import { readJson, withPosSession } from '@/lib/api/route-helpers'
import { cashSessionRepository } from '@/lib/repositories'

const schema = z.object({ openingFloat: z.number().int().nonnegative() })

export const POST = withPosSession(async ({ request }) => {
  const parsed = schema.safeParse(await readJson(request))
  if (!parsed.success) {
    return NextResponse.json({ error: 'Fundo de troco inválido.' }, { status: 422 })
  }
  return cashSessionRepository.open(parsed.data.openingFloat)
})
