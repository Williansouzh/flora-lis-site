import { NextResponse } from 'next/server'
import { z } from 'zod'
import { orderRepository } from '@/lib/repositories'
import { readJson, withPosSession } from '@/lib/api/route-helpers'
import { POS_PAYMENT_METHODS } from '@/types/order'

const posSchema = z.object({
  items: z
    .array(
      z.object({
        productId: z.string().min(1),
        variantLabel: z.string().nullish(),
        quantity: z.number().int().positive(),
      }),
    )
    .min(1)
    .max(200),
  payments: z
    .array(
      z.object({
        method: z.enum(POS_PAYMENT_METHODS),
        amount: z.number().int().nonnegative(),
      }),
    )
    .min(1)
    .max(5),
  discount: z.number().int().nonnegative().optional(),
  customerName: z.string().max(120).optional(),
  customerPhone: z.string().max(40).optional(),
  fiscal: z.boolean().optional(),
  buyerCnpj: z.string().regex(/^\d{14}$/).optional(),
  /*
   * Campos extras já CONGELADOS (rótulo + valor) pelo terminal. Diferente do
   * checkout público, aqui o rótulo pode chegar do cliente: quem opera o PDV é
   * a própria loja, autenticada por sessão de operador — o mesmo nível de
   * confiança que já permite lançar desconto arbitrário na venda.
   */
  extraFields: z
    .array(
      z.object({
        key: z.string().max(60),
        label: z.string().max(120),
        value: z.string().max(500),
      }),
    )
    .max(24)
    .optional(),
})

export const POST = withPosSession(async ({ request }) => {
  const parsed = posSchema.safeParse(await readJson(request))
  if (!parsed.success) {
    return NextResponse.json({ error: 'Dados da venda inválidos.' }, { status: 422 })
  }
  const order = await orderRepository.createPosSale(parsed.data)
  return { order }
})
