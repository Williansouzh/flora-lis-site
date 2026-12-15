import { NextResponse } from 'next/server'

/**
 * Retorno do OAuth do Melhor Envio. A URL cadastrada no app é
 * `https://<domínio da plataforma>/api/v1/shipping/oauth/callback`; o navegador do
 * lojista chega aqui com `code` e `state`. A API .NET identifica a loja pelo `state`
 * assinado, troca o código por token e responde com um redirecionamento de volta
 * ao painel da loja (`?melhorenvio=connected|error`), que repassamos como está.
 *
 * Sem sessão nem CSRF de propósito: quem chama é o Melhor Envio via navegador, e
 * a confiança está no `state` assinado pela API.
 */
export async function GET(request: Request) {
  const base = process.env.DOTNET_API_URL
  if (!base) {
    return NextResponse.json({ error: 'Frete nacional indisponível.' }, { status: 503 })
  }

  const target = new URL(`${base.replace(/\/$/, '')}/shipping/oauth/callback`)
  new URL(request.url).searchParams.forEach((value, key) => target.searchParams.set(key, value))

  try {
    const upstream = await fetch(target, {
      redirect: 'manual',
      cache: 'no-store',
      signal: AbortSignal.timeout(30_000),
    })
    const location = upstream.headers.get('location')
    if (upstream.status >= 300 && upstream.status < 400 && location) {
      return NextResponse.redirect(location, 302)
    }
    return NextResponse.json({ error: 'Não foi possível concluir a conexão.' }, { status: 502 })
  } catch {
    return NextResponse.json({ error: 'Não foi possível concluir a conexão.' }, { status: 502 })
  }
}
