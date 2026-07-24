import { ADMIN_CSRF_COOKIE, ADMIN_CSRF_HEADER } from '@/lib/security/admin-csrf'

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])

/**
 * Fetch do painel administrativo. Em mutações, envia o token double-submit
 * gravado quando a sessão é criada (ou renovado pelo proxy do /admin).
 */
export function adminFetch(
  input: RequestInfo | URL,
  init: RequestInit = {},
): Promise<Response> {
  const method = (init.method ?? 'GET').toUpperCase()
  if (SAFE_METHODS.has(method)) return fetch(input, init)

  const headers = new Headers(init.headers)
  const token = readBrowserCookie(ADMIN_CSRF_COOKIE)
  if (token) headers.set(ADMIN_CSRF_HEADER, token)

  return fetch(input, { ...init, headers })
}

function readBrowserCookie(name: string): string | undefined {
  if (typeof document === 'undefined') return undefined
  const prefix = `${name}=`
  const raw = document.cookie
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(prefix))
    ?.slice(prefix.length)

  if (!raw) return undefined
  try {
    return decodeURIComponent(raw)
  } catch {
    return undefined
  }
}
