import 'server-only'
import { NextResponse } from 'next/server'
import { ApiError } from '@/lib/api/client'
import {
  requireAdminSession,
  requireSuperAdminSession,
} from '@/lib/services/auth.service'
import type { SessionPayload } from '@/types/user'

/**
 * Wrappers para os Route Handlers (BFF) do admin. Centralizam os dois padrões
 * que antes se repetiam em toda rota protegida:
 *  1. checagem de sessão → 401 quando ausente;
 *  2. tradução de `ApiError` (erro de negócio da API NestJS) para a resposta
 *     HTTP com o mesmo status e mensagem.
 *
 * O handler recebe a sessão já validada e o `context` (com `params`) que o Next
 * passa ao route handler. Basta retornar dados — o wrapper serializa e trata
 * erros. Retorne uma `Response`/`NextResponse` explícita apenas quando precisar
 * de status/headers customizados (ex.: 201, 204). Para validação, lance
 * `ApiError(status, msg)` — o wrapper o converte na resposta correspondente.
 *
 * O generic `P` é o shape dos params dinâmicos da rota:
 *   withAdminSession(async ({ session }) => ...)                    // sem params
 *   withAdminSession<{ id: string }>(async ({ context }) => {      // rota [id]
 *     const { id } = await context.params
 *   })
 */

type RouteContext<P> = { params: Promise<P> }

interface HandlerArgs<P> {
  request: Request
  session: SessionPayload
  context: RouteContext<P>
}

function guard(requireSession: () => Promise<SessionPayload | null>) {
  return function wrap<P = Record<string, never>>(
    handler: (args: HandlerArgs<P>) => Promise<Response | unknown> | Response | unknown,
  ) {
    return async (request: Request, context: RouteContext<P>): Promise<Response> => {
      if (isCrossOriginMutation(request)) {
        return NextResponse.json(
          { error: 'Origem da requisição não permitida.' },
          { status: 403 },
        )
      }

      const session = await requireSession()
      if (!session) {
        return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 })
      }

      try {
        const result = await handler({ request, session, context })
        // Handler já devolveu uma Response pronta → repassa como está.
        if (result instanceof Response) return result
        return NextResponse.json(result)
      } catch (err) {
        if (err instanceof ApiError) {
          return NextResponse.json({ error: err.message }, { status: err.status })
        }
        throw err
      }
    }
  }
}

/**
 * SameSite reduz CSRF, mas não substitui a validação de Origin — sobretudo num
 * SaaS com subdomínios e domínios próprios. Requests sem Origin continuam
 * aceitas para Server Components, testes e integrações servidor-servidor.
 */
function isCrossOriginMutation(request: Request): boolean {
  if (request.method === 'GET' || request.method === 'HEAD') return false
  const origin = request.headers.get('origin')
  if (!origin) return false
  try {
    return new URL(origin).host !== new URL(request.url).host
  } catch {
    return true
  }
}

/** Exige um admin da loja (superadmin, master ou gerente). */
export const withAdminSession = guard(requireAdminSession)

/** Exige o superadmin da plataforma. */
export const withSuperAdminSession = guard(requireSuperAdminSession)

/** Lê e faz parse do corpo JSON; lança 400 amigável se inválido. */
export async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json()
  } catch {
    throw new ApiError(400, 'Corpo inválido.')
  }
}
