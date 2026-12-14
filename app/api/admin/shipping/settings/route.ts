import { apiFetch, type ApiV1RequestPath } from '@/lib/api/client'
import { withAdminSession } from '@/lib/api/route-helpers'

const PATH = '/shipping/settings' as ApiV1RequestPath

/** Configuração do frete nacional (Melhor Envio) da loja. Plano Profissional em diante. */
export const GET = withAdminSession(async () => apiFetch(PATH, { auth: 'admin' }))

export const PUT = withAdminSession(async ({ request }) =>
  apiFetch(PATH, { method: 'PUT', auth: 'admin', body: await request.json() }),
)
