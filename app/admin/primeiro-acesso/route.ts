import { NextResponse, type NextRequest } from 'next/server'
import { cookies } from 'next/headers'
import { apiFetch, ApiError } from '@/lib/api/client'
import { SESSION_COOKIE, isSecureCookie, verifySession } from '@/lib/services/session'
import {
  ADMIN_CSRF_COOKIE,
  ADMIN_CSRF_MAX_AGE,
  createAdminCsrfToken,
} from '@/lib/security/admin-csrf'

const SESSION_MAX_AGE = 60 * 60 * 8 // igual ao login normal do painel

/**
 * Login automático logo após criar a loja. O cadastro acontece em
 * floruna.com.br e o cookie de sessão é por host, então o código opaco viaja
 * no FRAGMENTO da URL (nunca chega a logs HTTP) até o endereço da loja, onde é
 * trocado pela sessão. Uso único, vale 2 minutos.
 */
export async function GET(request: NextRequest) {
  const nonce = request.headers.get('x-nonce') ?? ''
  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="referrer" content="no-referrer"><title>Abrindo o painel</title></head><body><p>Abrindo o painel da sua loja…</p><script nonce="${escapeAttribute(nonce)}">(async()=>{const g=new URLSearchParams(location.hash.slice(1)).get('g');history.replaceState(null,'',location.pathname);if(!g){location.replace('/admin/login');return}const r=await fetch(location.pathname,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({code:g}),credentials:'same-origin'});location.replace(r.ok?'/admin/comecar':'/admin/login')})()</script></body></html>`
  return new NextResponse(html, {
    headers: sensitiveHeaders({ 'Content-Type': 'text/html; charset=utf-8' }),
  })
}

export async function POST(request: NextRequest) {
  let code = ''
  try {
    const body = (await request.json()) as { code?: unknown }
    if (typeof body.code === 'string' && /^[a-f\d]{64}$/i.test(body.code)) code = body.code
  } catch {}
  if (!code) return NextResponse.json({ error: 'Código inválido.' }, { status: 400, headers: sensitiveHeaders() })

  try {
    const result = await apiFetch<{ accessToken: string }>(
      '/auth/admin/app-pairing/exchange',
      { method: 'POST', body: { code } },
    )
    const session = await verifySession(result.accessToken)
    // Só o master recém-criado entra por aqui; sessão de suporte tem rota própria.
    if (!session || session.role !== 'master' || session.impersonatedBy) {
      return NextResponse.json({ error: 'Sessão inválida.' }, { status: 401, headers: sensitiveHeaders() })
    }
    const store = await cookies()
    store.set(SESSION_COOKIE, result.accessToken, {
      httpOnly: true,
      secure: isSecureCookie(),
      sameSite: 'lax',
      path: '/',
      maxAge: SESSION_MAX_AGE,
    })
    store.set(ADMIN_CSRF_COOKIE, createAdminCsrfToken(), {
      httpOnly: false,
      secure: isSecureCookie(),
      sameSite: 'strict',
      path: '/',
      maxAge: ADMIN_CSRF_MAX_AGE,
    })
    return NextResponse.json({ ok: true }, { headers: sensitiveHeaders() })
  } catch (error) {
    const status = error instanceof ApiError ? error.status : 500
    return NextResponse.json({ error: 'Código inválido ou expirado.' }, { status, headers: sensitiveHeaders() })
  }
}

function sensitiveHeaders(extra: Record<string, string> = {}): Headers {
  return new Headers({
    'Cache-Control': 'no-store, private',
    Pragma: 'no-cache',
    'Referrer-Policy': 'no-referrer',
    ...extra,
  })
}

function escapeAttribute(value: string): string {
  return value.replace(/[^A-Za-z0-9+/=_-]/g, '')
}
