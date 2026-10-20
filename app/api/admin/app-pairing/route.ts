import { apiFetch } from '@/lib/api/client'
import { withAdminSession } from '@/lib/api/route-helpers'

/**
 * Gera o código do QR code de "App móvel" para quem está no painel. A API
 * amarra o código à loja do host e à sessão atual; o QR é montado no
 * navegador, com o domínio que está aberto.
 */
export const POST = withAdminSession(() =>
  apiFetch<{ code: string; expiresAt: string }>('/auth/admin/app-pairing', {
    method: 'POST',
    auth: 'admin',
  }),
)
