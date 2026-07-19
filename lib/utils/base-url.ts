import 'server-only'
import { headers } from 'next/headers'

/**
 * URL pública da LOJA que atende a request (multi-tenant): cada floricultura
 * vive no seu subdomínio ou domínio próprio, então sitemap, robots e JSON-LD
 * precisam apontar para o host de quem está acessando — não para uma URL fixa
 * da plataforma.
 *
 * Fora de uma request (build/prerender), cai em `NEXT_PUBLIC_SITE_URL`.
 */
export async function getBaseUrl(): Promise<string> {
  try {
    const hdrs = await headers()
    const host = hdrs.get('x-forwarded-host') ?? hdrs.get('host')
    if (host) {
      const proto =
        hdrs.get('x-forwarded-proto') ??
        (host.startsWith('localhost') || host.startsWith('127.') ? 'http' : 'https')
      return `${proto}://${host}`
    }
  } catch {
    // Sem contexto de request — usa o fallback abaixo.
  }
  return process.env.NEXT_PUBLIC_SITE_URL ?? 'https://floraelis.com.br'
}
