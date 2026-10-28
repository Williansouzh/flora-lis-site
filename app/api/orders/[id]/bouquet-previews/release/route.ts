import { orderRepository } from '@/lib/repositories'
import { withAdminSession } from '@/lib/api/route-helpers'

/** Loja libera o despacho sem esperar a resposta do cliente. */
export const POST = withAdminSession<{ id: string }>(async ({ context }) => {
  const { id } = await context.params
  const order = await orderRepository.releaseBouquet(id)
  return { order }
})
