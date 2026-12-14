import { apiFetch, type ApiV1RequestPath } from '@/lib/api/client'
import { withAdminSession } from '@/lib/api/route-helpers'

/** Atualiza o rastreio e o link da etiqueta no Melhor Envio. */
export const POST = withAdminSession<{ id: string }>(async ({ context }) => {
  const { id } = await context.params
  return apiFetch(`/orders/${encodeURIComponent(id)}/shipping-label/refresh` as ApiV1RequestPath, {
    method: 'POST',
    auth: 'admin',
    timeoutMs: 60_000,
  })
})
