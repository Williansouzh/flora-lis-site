import { NextResponse } from 'next/server'
import { z } from 'zod'
import { orderRepository } from '@/lib/repositories'
import { readJson, withAdminSession } from '@/lib/api/route-helpers'

const previewSchema = z.object({
  photoUrl: z.string().trim().min(1).max(2048),
  note: z.string().trim().max(500).optional(),
})

/** Loja envia a foto do buquê pronto para o cliente aprovar. */
export const POST = withAdminSession<{ id: string }>(async ({ request, context }) => {
  const { id } = await context.params
  const parsed = previewSchema.safeParse(await readJson(request))
  if (!parsed.success) {
    return NextResponse.json({ error: 'Envie a foto do buquê.' }, { status: 422 })
  }
  const order = await orderRepository.sendBouquetPreview(id, parsed.data)
  return NextResponse.json({ order }, { status: 201 })
})
