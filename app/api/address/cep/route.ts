import { NextResponse } from 'next/server'

interface ViaCepPayload {
  logradouro?: unknown
  bairro?: unknown
  localidade?: unknown
  uf?: unknown
  erro?: unknown
}

/**
 * Proxy mínimo do ViaCEP. O navegador não revela IP/referrer do cliente ao
 * provedor externo e respostas por CEP ficam cacheadas no servidor.
 */
export async function GET(request: Request) {
  const cep = new URL(request.url).searchParams.get('cep')?.replace(/\D/g, '') ?? ''
  if (!/^\d{8}$/.test(cep)) {
    return NextResponse.json({ error: 'CEP inválido.' }, { status: 400 })
  }

  try {
    const response = await fetch(`https://viacep.com.br/ws/${cep}/json/`, {
      headers: { Accept: 'application/json' },
      next: { revalidate: 60 * 60 * 24 },
      signal: AbortSignal.timeout(4_000),
    })
    if (!response.ok) {
      return NextResponse.json(
        { error: 'Serviço de CEP indisponível.' },
        { status: 502 },
      )
    }

    const data = (await response.json()) as ViaCepPayload
    // A ViaCEP responde ora `true`, ora o texto "true".
    if (data.erro === true || data.erro === 'true') {
      return NextResponse.json({ error: 'CEP não encontrado.' }, { status: 404 })
    }

    const street = stringField(data.logradouro)
    const neighborhood = stringField(data.bairro)
    const city = stringField(data.localidade)
    const state = stringField(data.uf).toUpperCase()
    if (!city || !/^[A-Z]{2}$/.test(state)) {
      return NextResponse.json(
        { error: 'Resposta inválida do serviço de CEP.' },
        { status: 502 },
      )
    }

    return NextResponse.json(
      { street, neighborhood, city, state },
      {
        headers: {
          'Cache-Control': 'public, max-age=3600, s-maxage=86400',
        },
      },
    )
  } catch (error) {
    const timedOut = error instanceof Error && error.name === 'TimeoutError'
    return NextResponse.json(
      {
        error: timedOut
          ? 'Consulta de CEP expirou.'
          : 'Não foi possível consultar o CEP.',
      },
      { status: timedOut ? 504 : 502 },
    )
  }
}

function stringField(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}
