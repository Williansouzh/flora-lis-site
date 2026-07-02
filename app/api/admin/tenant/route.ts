import { NextResponse } from 'next/server'
import { tenantRepository } from '@/lib/repositories'
import { requireAdminSession } from '@/lib/services/auth.service'
import { ApiError } from '@/lib/api/client'

/** Dados da loja atual (plano, limites, onboarding) para o painel. */
export async function GET() {
  const session = await requireAdminSession()
  if (!session) {
    return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 })
  }
  const tenant = await tenantRepository.me()
  return NextResponse.json(tenant)
}

/** Atualiza a própria loja (nome, domínio próprio, conclusão do onboarding). */
export async function PATCH(request: Request) {
  const session = await requireAdminSession()
  if (!session) {
    return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Corpo inválido.' }, { status: 400 })
  }

  const { name, customDomain, onboardingCompleted } = body as Record<string, unknown>
  const patch: Parameters<typeof tenantRepository.updateMe>[0] = {}
  if (typeof name === 'string') patch.name = name
  if (typeof customDomain === 'string') patch.customDomain = customDomain
  if (typeof onboardingCompleted === 'boolean') patch.onboardingCompleted = onboardingCompleted

  if (Object.keys(patch).length === 0) {
    return NextResponse.json({ error: 'Nenhum campo válido.' }, { status: 422 })
  }

  try {
    const tenant = await tenantRepository.updateMe(patch)
    return NextResponse.json(tenant)
  } catch (err) {
    if (err instanceof ApiError) {
      return NextResponse.json({ error: err.message }, { status: err.status })
    }
    throw err
  }
}
