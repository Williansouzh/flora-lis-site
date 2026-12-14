import { apiFetch, type ApiV1RequestPath } from '@/lib/api/client'
import { withAdminSession } from '@/lib/api/route-helpers'

type Params = { id: string }

const pathOf = (id: string) => `/orders/${encodeURIComponent(id)}/shipping-label` as ApiV1RequestPath

/**
 * Etiqueta do Melhor Envio do pedido. Gerar paga, gera e consulta no Melhor Envio
 * em sequência, por isso o prazo é largo; repetir é seguro (a API retoma do passo que parou).
 */
export const GET = withAdminSession<Params>(async ({ context }) => {
  const { id } = await context.params
  return apiFetch(pathOf(id), { auth: 'admin', timeoutMs: 30_000 })
})

export const POST = withAdminSession<Params>(async ({ request, context }) => {
  const { id } = await context.params
  const body = (await request.json().catch(() => ({}))) as { invoiceKey?: string }
  return apiFetch(pathOf(id), { method: 'POST', auth: 'admin', body, timeoutMs: 180_000 })
})

export const DELETE = withAdminSession<Params>(async ({ context }) => {
  const { id } = await context.params
  return apiFetch(pathOf(id), { method: 'DELETE', auth: 'admin', timeoutMs: 60_000 })
})
