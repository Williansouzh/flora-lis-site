import { NextResponse } from 'next/server'
import { teamRepository } from '@/lib/repositories'
import { ApiError } from '@/lib/api/client'
import { readJson, withAdminSession } from '@/lib/api/route-helpers'

/** Equipe da loja atual. */
export const GET = withAdminSession(async () => ({
  users: await teamRepository.list(),
}))

/** Adiciona um usuário (a API exige papel master). */
export const POST = withAdminSession(async ({ request }) => {
  const { name, email, password, role } = (await readJson(request)) as Record<
    string,
    unknown
  >
  if (
    typeof name !== 'string' ||
    typeof email !== 'string' ||
    typeof password !== 'string' ||
    (role !== 'master' && role !== 'gerente')
  ) {
    throw new ApiError(422, 'VALIDATION_FAILED', 'Campos obrigatórios ausentes.')
  }
  const user = await teamRepository.create({ name, email, password, role })
  return NextResponse.json(user, { status: 201 })
})
