import { apiFetch } from '@/lib/api/client'
import { readJson, withAdminSession } from '@/lib/api/route-helpers'

/** Orça, aprova, rejeita ou anota uma solicitação de pedido personalizado (admin). */
export const PATCH = withAdminSession<{ id: string }>(async ({ request, context }) => {
  const { id } = await context.params
  const { request: updated } = await apiFetch<{ request: unknown }>(
    `/custom-orders/${id}`,
    { method: 'PATCH', body: await readJson(request), auth: 'admin' },
  )
  return { request: updated }
})
