import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'
import { SESSION_COOKIE } from '@/lib/services/session'
import { ADMIN_CSRF_COOKIE } from '@/lib/security/admin-csrf'

export const dynamic = 'force-dynamic'

/**
 * Saída para uma sessão que a API recusou (401): loja removida, sessão de
 * outra loja neste host ou sessão revogada. O token continua com assinatura
 * válida, então o proxy e a página de login o aceitariam e o painel ficaria
 * entre um 500 e um loop de redirecionamento. Aqui o cookie é apagado (só
 * Route Handler e Server Action podem alterar cookies) e a pessoa volta ao
 * login. Não revoga nada na API: a sessão já não vale lá.
 */
export async function GET() {
  const cookieStore = await cookies()
  cookieStore.delete(SESSION_COOKIE)
  cookieStore.delete(ADMIN_CSRF_COOKIE)
  // Location relativo: atrás do proxy, `request.url` pode trazer o host
  // interno do container em vez do domínio da loja.
  return new NextResponse(null, { status: 303, headers: { Location: '/admin/login' } })
}
