import { NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

/**
 * Versão do FRONT em execução.
 *
 * Existe separada da `/api/v1/health` (que é da API NestJS) porque `web` e `api`
 * são imagens distintas e podem divergir: um build pode falhar e o outro
 * passar, deixando metade do deploy antiga. Comparar as duas responde "o
 * deploy aplicou tudo?" sem entrar no servidor.
 *
 * Expõe apenas o SHA do commit — nenhum caminho, dependência ou variável.
 */
export function GET() {
  return NextResponse.json({
    service: 'web',
    version: process.env.GIT_SHA ?? 'dev',
  })
}
