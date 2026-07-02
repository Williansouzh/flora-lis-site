import { NextResponse } from 'next/server'
import { tenantRepository } from '@/lib/repositories'
import { requireAdminSession } from '@/lib/services/auth.service'
import { ApiError } from '@/lib/api/client'

/** Situação do plano da loja (painel "Plano"). */
export async function GET() {
  const session = await requireAdminSession()
  if (!session) {
    return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 })
  }
  const status = await tenantRepository.billingStatus()
  return NextResponse.json(status)
}

/** Inicia o upgrade para o plano Profissional (retorna URL do checkout MP). */
export async function POST() {
  const session = await requireAdminSession()
  if (!session) {
    return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 })
  }

  try {
    const result = await tenantRepository.upgrade()
    return NextResponse.json(result)
  } catch (err) {
    if (err instanceof ApiError) {
      return NextResponse.json({ error: err.message }, { status: err.status })
    }
    throw err
  }
}
