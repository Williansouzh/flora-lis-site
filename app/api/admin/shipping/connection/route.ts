import { apiFetch, type ApiV1RequestPath } from '@/lib/api/client'
import { withAdminSession } from '@/lib/api/route-helpers'

const PATH = '/shipping/connection' as ApiV1RequestPath

/** Estado da conexão com a conta do Melhor Envio (a API nunca devolve token). */
export const GET = withAdminSession(async () => apiFetch(PATH, { auth: 'admin' }))

/** Desconecta a conta. */
export const DELETE = withAdminSession(async () => {
  await apiFetch(PATH, { method: 'DELETE', auth: 'admin' })
  return { ok: true }
})
