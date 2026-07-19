import { NextResponse, type NextRequest } from 'next/server'
import { SESSION_COOKIE, verifySession } from '@/lib/services/session'

/**
 * Proxy (middleware) do Next.js 16.
 * Protege todas as rotas /admin/** exceto /admin/login. Como usamos `jose`
 * (compatível com Edge), a verificação do JWT acontece aqui no edge antes de
 * a página renderizar.
 */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl

  // Login e recuperação de senha são públicos.
  if (pathname === '/admin/login' || pathname === '/admin/recuperar-senha') {
    return NextResponse.next()
  }

  const token = request.cookies.get(SESSION_COOKIE)?.value
  const session = await verifySession(token)

  if (!session) {
    const loginUrl = new URL('/admin/login', request.url)
    return NextResponse.redirect(loginUrl)
  }

  return NextResponse.next()
}

export const config = {
  matcher: ['/admin/:path*'],
}
