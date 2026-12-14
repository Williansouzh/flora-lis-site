import { NextResponse } from 'next/server'
import { apiFetch, ApiError, type ApiV1RequestPath } from '@/lib/api/client'

/**
 * Cotação pública do frete nacional (checkout). A API sempre responde 200 —
 * `available=false` e `fallback` cobrem plano, conta desconectada e falha do
 * Melhor Envio — então o checkout nunca quebra por causa do frete.
 */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    zipCode?: unknown
    items?: unknown
  } | null
  if (!body || typeof body.zipCode !== 'string' || !Array.isArray(body.items)) {
    return NextResponse.json({ error: 'Dados inválidos.' }, { status: 400 })
  }
  try {
    // Prazo próprio: a cotação do Melhor Envio pode passar dos 8 s padrão.
    const quote = await apiFetch('/shipping/quote' as ApiV1RequestPath, {
      method: 'POST',
      body: { zipCode: body.zipCode, items: body.items },
      timeoutMs: 15_000,
    })
    return NextResponse.json(quote)
  } catch (err) {
    if (err instanceof ApiError) {
      return NextResponse.json({ error: err.message }, { status: err.status })
    }
    throw err
  }
}
