import { apiFetch, type ApiV1RequestPath } from '@/lib/api/client'
import { withAdminSession } from '@/lib/api/route-helpers'

/** Devolve o endereço de autorização do Melhor Envio; o painel manda o lojista para lá. */
export const POST = withAdminSession(async () =>
  apiFetch('/shipping/connection/start' as ApiV1RequestPath, { method: 'POST', auth: 'admin' }),
)
